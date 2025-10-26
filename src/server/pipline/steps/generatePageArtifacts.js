import fs from "node:fs/promises";
import path from "node:path";
import pLimit from "p-limit";
import { generateImages } from "@/server/image/doubao";
import { toPublicPath } from "@/server/pipline/utils";

const CONTENT_TYPE_EXTENSION = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp"
};

function inferExtension(url, contentType) {
    const normalisedType = typeof contentType === "string"
        ? contentType.split(";")[0].trim().toLowerCase()
        : "";
    if (normalisedType && CONTENT_TYPE_EXTENSION[normalisedType]) {
        return CONTENT_TYPE_EXTENSION[normalisedType];
    }
    try {
        const { pathname } = new URL(url);
        const ext = path.extname(pathname);
        if (ext) return ext;
    } catch (err) {
        // 忽略 URL 解析异常，使用默认后缀
    }
    return ".jpg";
}

async function downloadImageToFile({ url, pageIndex, variantIndex, outputDir, logger }) {
    const variantLog = logger.child({ pageIndex, variant: variantIndex + 1 });
    let response;
    try {
        response = await fetch(url);
    } catch (err) {
        variantLog.error({ err, url }, "请求豆包图片 URL 失败");
        throw err;
    }

    if (!response.ok) {
        const error = new Error(`下载豆包图片失败，HTTP ${response.status}`);
        variantLog.error({
            status: response.status,
            statusText: response.statusText,
            url
        }, "下载豆包图片返回非 2xx 状态");
        throw error;
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const extension = inferExtension(url, response.headers?.get?.("content-type"));
    const fileName = variantIndex === 0
        ? `page_${pageIndex}${extension}`
        : `page_${pageIndex}_variant_${variantIndex + 1}${extension}`;
    const absolutePath = path.join(outputDir, fileName);

    await fs.writeFile(absolutePath, buffer);

    const publicPath = toPublicPath(absolutePath);
    variantLog.debug({ publicPath }, "豆包图片已保存到本地");
    return publicPath;
}

function buildSequentialPrompt(plan, continuityHistory) {
    const continuitySegments = [];
    if (continuityHistory.length) {
        continuitySegments.push(`延续前页要点：${continuityHistory.slice(-2).join(" | ")}`);
    }
    continuitySegments.push(`本页衔接提示：${plan.page.continuity.fromPrevious}；下一页铺垫：${plan.page.continuity.toNext}`);
    return [plan.basePrompt, ...continuitySegments].join(" ");
}

function buildParallelPrompt(plan) {
    return `${plan.basePrompt} 本页衔接提示：${plan.page.continuity.fromPrevious}；下一页铺垫：${plan.page.continuity.toNext}`;
}

/**
 * 根据页面计划批量调用图像生成服务，并收集远程图片 URL 及元信息。
 * @param {object} params 调度参数集合。
 * @param {Array} params.plans 分镜页面计划。
 * @param {number|string} params.runId 本次流水线唯一标识，用于日志与文件命名。
 * @param {string} params.outputDir 输出目录的绝对路径。
 * @param {string} params.pageSize 目标图片尺寸，形如 `1080x5400`。
 * @param {number} params.pageImageCount 每页保留的图片变体数量。
 * @param {boolean} params.sequentialPages 是否按顺序逐页生成，保障上下文衔接。
 * @param {number} params.parallelLimit 并发阈值，控制同时进行的生成任务数。
 * @param {import("pino").Logger} params.logger 用于记录详细日志。
 * @returns {Promise<Array>} 成功收集的远程图片信息，按页序升序排列。
 * @throws {Error} 任一页面无可用图片或 Doubao 异常时抛出。
 */
export async function generatePageArtifacts({
    plans,
    runId,
    outputDir,
    pageSize,
    pageImageCount,
    sequentialPages,
    parallelLimit,
    logger
}) {
    const pageOutputs = [];
    const continuityHistory = [];

    const saveImages = async (plan, promptText) => {
        const pageLog = logger.child({ pageIndex: plan.idx + 1 });
        const promptPreview = promptText.length > 500 ? `${promptText.slice(0, 500)}…` : promptText;
        pageLog.debug({ promptPreview }, "Generating page image");

        const references = Array.isArray(plan.references)
            ? plan.references
                .map(ref => {
                    if (typeof ref === "string") {
                        const trimmed = ref.trim();
                        return trimmed.length ? { url: trimmed } : null;
                    }
                    if (ref && typeof ref.url === "string") {
                        const trimmed = ref.url.trim();
                        return trimmed.length ? { url: trimmed } : null;
                    }
                    return null;
                })
                .filter((entry, index, all) => entry && all.findIndex(item => item?.url === entry.url) === index)
                .slice(0, 2)
            : [];
        const referenceUrls = references.map(entry => entry.url);
        if (referenceUrls.length > 0) {
            pageLog.debug({
                references: referenceUrls
            }, "Applying context image references");
        }

        const pageResult = {
            pageIndex: plan.idx + 1,
            files: [],
            urls: [],
            references: referenceUrls,
            pagePlan: {
                idx: plan.idx,
                prompt: promptText,
                continuityNote: plan.continuityNote,
                page: plan.page
            }
        };

        let images;
        try {
            images = await generateImages({
                prompt: promptText,
                size: pageSize,
                maxImages: pageImageCount,
                sequential: sequentialPages,
                references
            });
        } catch (err) {
            if (err?.code === "DOUBAO_SENSITIVE_OUTPUT") {
                pageResult.skipReason = err.message || "Doubao blocked image output due to sensitive content";
                pageLog.warn({
                    err: err.message,
                    references: referenceUrls
                }, "Doubao blocked sensitive content output for page; skipping artifacts");
                pageOutputs.push(pageResult);
                return pageResult;
            }
            throw err;
        }

        const imagesToPersist = images.slice(0, pageImageCount);
        if (imagesToPersist.length < images.length) {
            pageLog.warn({
                requested: pageImageCount,
                received: images.length,
                persisted: imagesToPersist.length
            }, "Doubao returned more images than requested; extra variants ignored");
        }

        for (let variantIdx = 0; variantIdx < imagesToPersist.length; variantIdx += 1) {
            const image = imagesToPersist[variantIdx];
            if (image?.buffer) {
                pageLog.warn({ variant: variantIdx + 1 }, "Doubao returned unexpected buffer payload; ignoring");
            }

            if (typeof image?.url === "string" && image.url.length > 0) {
                pageResult.urls.push({ url: image.url, meta: image.meta });
                try {
                    const savedRelativePath = await downloadImageToFile({
                        url: image.url,
                        pageIndex: plan.idx + 1,
                        variantIndex: variantIdx,
                        outputDir,
                        logger: pageLog
                    });
                    pageResult.files.push({ path: savedRelativePath, meta: image.meta });
                } catch (err) {
                    pageLog.error({
                        err,
                        variant: variantIdx + 1,
                        url: image.url
                    }, "保存豆包图片到本地失败");
                    throw err;
                }
                pageLog.debug({
                    variant: variantIdx + 1,
                    url: image.url,
                    meta: image.meta,
                    saved: pageResult.files[pageResult.files.length - 1]?.path
                }, "Page image variant available via URL");
                continue;
            }

            pageLog.warn({ variant: variantIdx + 1 }, "Doubao returned variant without URL");
        }

        if (pageResult.files.length === 0 && pageResult.urls.length === 0) {
            const error = new Error("Doubao did not return usable image data for page");
            pageLog.error({ images }, "Page image generation yielded no artifacts");
            throw error;
        }

        pageOutputs.push(pageResult);
        pageLog.info({
            urls: pageResult.urls.length
        }, "Page image variants ready via URL");

        return pageResult;
    };

    if (sequentialPages) {
        for (const plan of plans) {
            const promptText = buildSequentialPrompt(plan, continuityHistory);
            await saveImages(plan, promptText);
            continuityHistory.push(plan.continuityNote);
            if (continuityHistory.length > 3) continuityHistory.shift();
        }
    } else {
        const limit = pLimit(parallelLimit);
        await Promise.all(plans.map(plan =>
            limit(async () => {
                const promptText = buildParallelPrompt(plan);
                await saveImages(plan, promptText);
            })
        ));
    }

    pageOutputs.sort((a, b) => a.pageIndex - b.pageIndex);
    return pageOutputs;
}
