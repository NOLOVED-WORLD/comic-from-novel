import fs from "node:fs/promises";
import path from "node:path";
import { makeStoryboard } from "@/server/storyboard/service";
import { createChildLogger } from "@/server/lib/logger";
import { buildPagePlans } from "@/server/pipline/pagePrompts";
import { generatePageArtifacts } from "@/server/pipline/steps/generatePageArtifacts";
import { resolvePipelineConfig, resolvePageSize } from "@/server/pipline/options";
import { resolveStylePrompt } from "@/server/pipline/styles";

const NOVEL_PREVIEW_LENGTH = 200;
const log = createChildLogger({ module: "pipeline.run" });

function previewNovel(novelText) {
    const raw = `${novelText || ""}`;
    if (raw.length <= NOVEL_PREVIEW_LENGTH) return raw;
    return `${raw.slice(0, NOVEL_PREVIEW_LENGTH)} ...`;
}

function ensureStoryboardHasSize(storyboard, pageSize) {
    return {
        ...storyboard,
        pageSize,
        pages: storyboard.pages.map(page => ({
            ...page,
            size: pageSize
        }))
    };
}

function calculateStoryboardMetrics(storyboard) {
    const pageCount = storyboard.pages.length;
    const panelTotal = storyboard.pages.reduce((sum, page) => sum + page.panels.length, 0);
    return { pageCount, panelTotal };
}

export function createPipelineContext(rawOptions = {}) {
    const runId = Date.now();
    return {
        runId,
        startedAt: Date.now(),
        config: resolvePipelineConfig(rawOptions),
        logger: log.child({ runId })
    };
}

export async function generateStoryboardStage(novelText, context) {
    const { config, logger } = context;
    logger.info({ novelPreview: previewNovel(novelText) }, "Starting comic pipeline");

    const storyboard = await makeStoryboard(novelText, {
        style: config.pageStyle,
        pageSize: config.pageSize
    });

    const resolvedPageSize = resolvePageSize(config.pageSize, storyboard.pageSize);
    if (resolvedPageSize !== config.pageSize) {
        logger.warn(
            { requested: config.pageSize, returned: storyboard.pageSize },
            "Storyboard page size differs from request"
        );
    }

    const metrics = calculateStoryboardMetrics(storyboard);
    logger.info({
        title: storyboard.title,
        pageCount: metrics.pageCount,
        panelTotal: metrics.panelTotal,
        pageStyle: storyboard.style,
        pageImageCount: config.pageImageCount,
        pageSize: resolvedPageSize,
        roles: storyboard.roles.map(role => role.name)
    }, "Storyboard created");

    return {
        storyboard,
        resolvedPageSize,
        ...metrics
    };
}

export function buildPagePlansStage(storyboard, resolvedPageSize, panelTotal, logger) {
    const stylePrompt = resolveStylePrompt(storyboard.style);
    const pagePlans = buildPagePlans(storyboard, {
        stylePrompt,
        pageSize: resolvedPageSize
    });

    logger.debug({
        pageCount: pagePlans.length,
        totalPanels: panelTotal
    }, "Image prompts prepared");

    return pagePlans;
}

export async function ensureOutputDirectory(runId, logger) {
    const outDir = path.join(process.cwd(), "public", "comics", `run-${runId}`);
    await fs.mkdir(outDir, { recursive: true });
    logger.info({ outDir: path.relative(process.cwd(), outDir) }, "Output directory ready");
    return outDir;
}

export async function generateArtifactsStage(pagePlans, resolvedPageSize, context, outDir) {
    const { config, runId, logger } = context;
    return generatePageArtifacts({
        plans: pagePlans,
        runId,
        outDir,
        pageSize: resolvedPageSize,
        pageImageCount: config.pageImageCount,
        sequentialPages: config.sequentialPages,
        parallelLimit: config.parallelLimit,
        logger
    });
}

export async function persistStoryboardStage(storyboard, resolvedPageSize, outDir, context) {
    const serialisableStoryboard = ensureStoryboardHasSize(storyboard, resolvedPageSize);
    const storyboardPath = path.join(outDir, "storyboard.json");
    await fs.writeFile(storyboardPath, JSON.stringify(serialisableStoryboard, null, 2));
    const publicPath = path.posix.join("/comics", `run-${context.runId}`, "storyboard.json");
    context.logger.info({
        storyboardPath: publicPath
    }, "Storyboard JSON saved");
    return publicPath;
}

export function finalisePipeline(context, storyboardStageResult, pageArtifacts, extras = {}) {
    const { config, runId, logger } = context;
    const { resolvedPageSize, pageCount, panelTotal, storyboard } = storyboardStageResult;

    const durationMs = extras.durations?.totalMs ?? (Date.now() - context.startedAt);
    const scriptDurationMs = extras.durations?.scriptMs ?? null;
    const imageDurationMs = extras.durations?.imageMs ?? null;

    logger.info({
        durationMs,
        scriptDurationMs,
        imageDurationMs,
        pageImageCount: config.pageImageCount,
        pageSize: resolvedPageSize,
        sequentialPages: config.sequentialPages
    }, "Comic pipeline finished");

    return {
        outDir: `/comics/run-${runId}`,
        storyboardPath: extras.storyboardPath ?? path.posix.join("/comics", `run-${runId}`, "storyboard.json"),
        pages: pageCount,
        panels: panelTotal,
        pageStyle: storyboard.style,
        pageImageCount: config.pageImageCount,
        pageSize: resolvedPageSize,
        sequentialPages: config.sequentialPages,
        pageArtifacts,
        pagePlans: extras.pagePlans ?? [],
        durations: {
            scriptMs: scriptDurationMs,
            imageMs: imageDurationMs,
            totalMs: durationMs
        }
    };
}

/**
 * 执行长图漫画生成流水线：先制作分镜，再按规划批量产出页面图片并落盘。
 * @param {string} novelText 原始小说或剧本文本，需包含完整剧情。
 * @param {object} rawOptions 流水线配置，例如页面风格、尺寸、并发度。
 * @returns {Promise<object>} 返回输出目录、页面统计与图片产物明细。
 * @throws {Error} 任一步骤失败（LLM 不合规、绘图产物缺失等）都会抛错，调用方需兜底。
 */
export async function runPipeline(novelText, rawOptions = {}) {
    const context = createPipelineContext(rawOptions);
    const scriptStageStartedAt = Date.now();
    const storyboardStageResult = await generateStoryboardStage(novelText, context);
    const pagePlans = buildPagePlansStage(
        storyboardStageResult.storyboard,
        storyboardStageResult.resolvedPageSize,
        storyboardStageResult.panelTotal,
        context.logger
    );
    const scriptStageDurationMs = Date.now() - scriptStageStartedAt;
    const outDir = await ensureOutputDirectory(context.runId, context.logger);
    const imageStageStartedAt = Date.now();
    const pageArtifacts = await generateArtifactsStage(
        pagePlans,
        storyboardStageResult.resolvedPageSize,
        context,
        outDir
    );
    const imageStageDurationMs = Date.now() - imageStageStartedAt;
    const storyboardPath = await persistStoryboardStage(
        storyboardStageResult.storyboard,
        storyboardStageResult.resolvedPageSize,
        outDir,
        context
    );
    const totalDurationMs = Date.now() - context.startedAt;
    const pagePlanPayload = pagePlans.map(plan => ({
        idx: plan.idx,
        basePrompt: plan.basePrompt,
        continuityNote: plan.continuityNote,
        page: plan.page
    }));
    return finalisePipeline(context, storyboardStageResult, pageArtifacts, {
        durations: {
            scriptMs: scriptStageDurationMs,
            imageMs: imageStageDurationMs,
            totalMs: totalDurationMs
        },
        storyboardPath,
        pagePlans: pagePlanPayload
    });
}
