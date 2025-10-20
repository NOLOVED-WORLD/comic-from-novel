import fs from "node:fs/promises";
import path from "node:path";
import pLimit from "p-limit";
import {makeStoryboard} from "@/server/storyboard/service";
import {generateImages} from "../image/doubao";
import {createChildLogger} from "@/server/lib/logger";
import {env} from "@/server/config/env";

const log = createChildLogger({ module: "pipeline.run" });

function normaliseSize(value) {
    if (!value) return undefined;
    const raw = value.toString().trim();
    if (/^\d+\s*[xX]\s*\d+$/.test(raw)) {
        const [w, h] = raw.split(/[xX]/).map(part => part.trim());
        return `${w}x${h}`;
    }
    return raw.toUpperCase();
}

function preparePagePrompts(storyboard) {
    const stylePreset = storyboard.style === "manga-bw"
        ? "Vertical manga page, 1080x5400, black and white, screentone, cinematic lighting, no text overlays"
        : "Vertical comic page, 1080x5400, vibrant colors, clean outlines, cinematic lighting, no text overlays";

    const globalStoryNotes = [
        storyboard.logline ? `Logline: ${storyboard.logline}` : null,
        storyboard.premise ? `Premise: ${storyboard.premise}` : null,
        `Tone: ${storyboard.tone}`,
        `Themes: ${storyboard.themes.join("、")}`
    ].filter(Boolean).join(" / ");

    const roleDirectives = storyboard.roles.map(role => {
        const {appearance, personality} = role;
        return [
            `${role.name}: ${role.visualCard}`,
            `physique ${appearance.physique}`,
            `features ${appearance.features}`,
            `attire ${appearance.attire}`,
            `palette ${appearance.palette}`,
            `traits ${personality.traits.join("/")}`,
            `voice ${personality.voice}`
        ].join("; ");
    }).join(" | ");

    const beatMap = new Map(storyboard.narrativeOutline.map(beat => [beat.id, beat]));

    return storyboard.pages.map((page, idx) => {
        const beat = beatMap.get(page.beatId);
        const panelDetails = page.panels.map((panel, panelIdx) => {
            const settingPieces = [
                panel.setting.time,
                panel.setting.location,
                panel.setting.environment,
                panel.setting.lighting,
                panel.setting.weather,
                panel.setting.props
            ].filter(Boolean).join("；");

            const characters = panel.characters.map(character => {
                const focus = character.focus ? `，镜头关注 ${character.focus}` : "";
                return `${character.name}：姿态 ${character.pose}，表情 ${character.expression}，互动 ${character.interaction}${focus}`;
            }).join(" | ");

            const dialogue = (panel.dialogue || []).length
                ? `对白：${panel.dialogue.map(line => `${line.who}：「${line.text}」`).join("；")}`
                : "对白：无";

            const narration = panel.narration ? `旁白：${panel.narration}` : "";

            return [
                `Panel ${panelIdx + 1} (${panel.id})`,
                `镜头 ${panel.shot}`,
                `焦点 ${panel.focus}`,
                `场景 ${settingPieces}`,
                `动作 ${panel.action}`,
                `人物 ${characters}`,
                `摄影 ${panel.camera.angle} 角度，运动 ${panel.camera.movement}，取景 ${panel.camera.framing}`,
                dialogue,
                narration
            ].filter(Boolean).join("；");
        }).join(" ");

        const beatContext = beat
            ? `对应节奏 ${beat.title}：概要 ${beat.summary}；冲突 ${beat.conflict}；结果 ${beat.outcome}`
            : "";

        const continuity = `承接：${page.continuity.fromPrevious}；延伸：${page.continuity.toNext}`;

        const baseParts = [
            stylePreset,
            "Top-to-bottom reading order, cinematic pacing, multiple panels within one vertical long strip, avoid speech bubbles.",
            globalStoryNotes,
            `角色一致性：${roleDirectives}`,
            `页面标题 ${page.title}，摘要 ${page.summary}`,
            `时间线：${page.timeline}`,
            `排布：${page.layout}`,
            `氛围：${page.mood}`,
            continuity,
            beatContext,
            `分镜拆解：${panelDetails}`
        ].filter(Boolean);

        return {
            idx,
            page,
            basePrompt: baseParts.join(" "),
            continuityNote: `${page.title}：${page.summary}（${page.mood}）`
        };
    });
}

export async function runPipeline(novelText, options = {}) {
    const {
        pageStyle = "manga-bw",
        pageImageCount = 1,
        pageSize,
        sequentialPages = false,
        parallelLimit = 6
    } = options;

    const runId = Date.now();
    const startedAt = Date.now();
    const runLog = log.child({ runId });

    runLog.info({ novelPreview: `${(novelText || "").slice(0, 200)}` }, "Starting comic pipeline");

    const storyboard = await makeStoryboard(novelText, pageStyle);

    const defaultSize = normaliseSize(env.doubao.defaultSize) || "1080x5400";
    const resolvedPageSize = normaliseSize(pageSize) || normaliseSize(storyboard.pageSize) || defaultSize;
    const pageCount = storyboard.pages.length;
    const panelTotal = storyboard.pages.reduce((sum, page) => sum + page.panels.length, 0);

    runLog.info({
        title: storyboard.title,
        pageCount,
        panelTotal,
        pageStyle,
        pageImageCount,
        pageSize: resolvedPageSize,
        roles: storyboard.roles.map(role => role.name)
    }, "Storyboard created");

    const pagePlans = preparePagePrompts(storyboard);
    runLog.debug({
        pageCount: pagePlans.length,
        totalPanels: panelTotal
    }, "Image prompts prepared");

    const outDir = path.join(process.cwd(), "public", "comics", `run-${runId}`);
    await fs.mkdir(outDir, { recursive: true });
    runLog.info({ outDir: path.relative(process.cwd(), outDir) }, "Output directory ready");

    const pageOutputs = [];
    const continuityHistory = [];

    const saveImages = async (plan, promptText) => {
        const pageLog = runLog.child({ pageIndex: plan.idx + 1 });
        const promptPreview = promptText.length > 500 ? `${promptText.slice(0, 500)}…` : promptText;
        pageLog.debug({ promptPreview }, "Generating page image");

        const images = await generateImages({
            prompt: promptText,
            size: resolvedPageSize,
            maxImages: pageImageCount,
            sequential: sequentialPages ? { mode: "auto" } : null
        });

        const imagesToPersist = images.slice(0, pageImageCount);
        if (imagesToPersist.length < images.length) {
            pageLog.warn({
                requested: pageImageCount,
                received: images.length,
                persisted: imagesToPersist.length
            }, "Doubao returned more images than requested; extra variants ignored");
        }

        const pageResult = {
            pageIndex: plan.idx + 1,
            files: [],
            urls: []
        };

        const requireSuffix = imagesToPersist.length > 1;

        await Promise.all(imagesToPersist.map(async (image, variantIdx) => {
            const variantSuffix = requireSuffix ? `_v${variantIdx + 1}` : "";
            const fileName = `page_${plan.idx + 1}${variantSuffix}.png`;
            const filePath = path.join(outDir, fileName);
            const webPath = path.posix.join("/comics", `run-${runId}`, fileName);

            if (image?.buffer) {
                await fs.writeFile(filePath, image.buffer);
                pageResult.files.push({
                    path: webPath,
                    bytes: image.buffer.length,
                    meta: image.meta
                });
                pageLog.debug({
                    savedAs: webPath,
                    bytes: image.buffer.length,
                    variant: variantIdx + 1,
                    meta: image.meta
                }, "Page image variant saved");
                return;
            }

            if (image?.url) {
                pageResult.urls.push({
                    url: image.url,
                    meta: image.meta
                });
                pageLog.debug({
                    variant: variantIdx + 1,
                    url: image.url,
                    meta: image.meta
                }, "Page image variant available via URL");
                return;
            }

            pageLog.warn({ variant: variantIdx + 1 }, "Doubao returned variant without buffer or URL");
        }));

        if (pageResult.files.length === 0 && pageResult.urls.length === 0) {
            const error = new Error("Doubao did not return usable image data for page");
            pageLog.error({ images }, "Page image generation yielded no artifacts");
            throw error;
        }

        pageOutputs.push(pageResult);
        pageLog.info({
            files: pageResult.files.length,
            urls: pageResult.urls.length
        }, "Page image ready");
    };

    if (sequentialPages) {
        for (const plan of pagePlans) {
            const continuitySegments = [];
            if (continuityHistory.length) {
                continuitySegments.push(`延续前页要点：${continuityHistory.slice(-2).join(" | ")}`);
            }
            continuitySegments.push(`本页衔接提示：${plan.page.continuity.fromPrevious}；下一页铺垫：${plan.page.continuity.toNext}`);
            const promptText = [plan.basePrompt, ...continuitySegments].join(" ");
            await saveImages(plan, promptText);
            continuityHistory.push(plan.continuityNote);
            if (continuityHistory.length > 3) continuityHistory.shift();
        }
    } else {
        const limit = pLimit(parallelLimit);
        await Promise.all(pagePlans.map(plan =>
            limit(async () => {
                const promptText = `${plan.basePrompt} 本页衔接提示：${plan.page.continuity.fromPrevious}；下一页铺垫：${plan.page.continuity.toNext}`;
                await saveImages(plan, promptText);
            })
        ));
    }

    const storyboardPath = path.join(outDir, "storyboard.json");
    await fs.writeFile(storyboardPath, JSON.stringify(storyboard, null, 2));
    runLog.info({ storyboardPath: path.posix.join("/comics", `run-${runId}`, "storyboard.json") }, "Storyboard JSON saved");

    const durationMs = Date.now() - startedAt;
    pageOutputs.sort((a, b) => a.pageIndex - b.pageIndex);
    runLog.info({ durationMs, pageImageCount, pageSize: resolvedPageSize, sequentialPages }, "Comic pipeline finished");

    return {
        outDir: `/comics/run-${runId}`,
        pages: pageCount,
        panels: panelTotal,
        pageImageCount,
        pageSize: resolvedPageSize,
        sequentialPages,
        pageArtifacts: pageOutputs
    };
}
