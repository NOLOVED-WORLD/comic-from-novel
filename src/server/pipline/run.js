import fs from "node:fs/promises";
import path from "node:path";
import { env } from "@/server/config/env";
import { makeStoryboard } from "@/server/storyboard/service";
import { ingestExcerptToMemory } from "@/server/memory/service";
import { createChildLogger } from "@/server/lib/logger";
import { buildPagePlans } from "@/server/pipline/pagePrompts";
import { generatePageArtifacts } from "@/server/pipline/steps/generatePageArtifacts";
import { resolvePipelineConfig, resolvePageSize } from "@/server/pipline/options";
import { resolveStylePrompt } from "@/server/pipline/styles";
import {
    previewExcerpt,
    ensureStoryboardHasSize,
    calculateStoryboardMetrics,
    toSlug,
    normalisePipelineInput,
    toPublicPath
} from "@/server/pipline/utils";
import { buildManifest } from "@/server/pipline/manifest";
import { resolveSessionSlug } from "@/server/session/slug";

const log = createChildLogger({ module: "pipeline.run" });

/**
 * 构造流水线运行上下文，统一 run/session 标识与配置。
 */
export function createPipelineContext({
    sessionId,
    runId,
    pipelineOptions
} = {}) {
    const timestamp = Date.now();
    const resolvedRunId = (runId && `${runId}`.trim()) || `run-${timestamp}`;
    const resolvedSessionId = (sessionId && `${sessionId}`.trim()) || `session-${resolvedRunId}`;
    const sessionSlug = resolveSessionSlug(resolvedSessionId);
    const runSlug = toSlug(resolvedRunId, resolvedRunId);

    return {
        sessionId: resolvedSessionId,
        sessionSlug,
        runId: resolvedRunId,
        runSlug,
        startedAt: Date.now(),
        config: resolvePipelineConfig(pipelineOptions),
        logger: log.child({ sessionId: resolvedSessionId, runId: resolvedRunId })
    };
}

/**
 * 记忆阶段：调用抽取服务更新记忆并生成新的快照摘要。
 */
export async function ingestMemoryStage({
    excerptText,
    userInstructions,
    metadataUpdates,
    memoryProviderOptions
}, context) {
    const startedAt = Date.now();
    const result = await ingestExcerptToMemory({
        sessionId: context.sessionId,
        runId: context.runId,
        excerptText,
        userInstructions,
        metadataUpdates,
        providerOptions: memoryProviderOptions
    });
    const durationMs = Date.now() - startedAt;
    context.logger.info({
        snapshotId: result.snapshot.id,
        updatedNotes: result.updatedNotes?.length ?? 0,
        durationMs
    }, "Memory snapshot prepared");
    return {
        ...result,
        durationMs
    };
}

/**
 * 编剧阶段：结合记忆摘要与最新片段生成符合 Schema 的分镜。
 */
export async function generateStoryboardStage({
    excerptText,
    memorySnapshotSummary,
    userInstructions,
    storyboardOptions
}, context) {
    const { config, logger } = context;
    logger.info({
        excerptPreview: previewExcerpt(excerptText)
    }, "Starting storyboard stage");

    const storyboardResult = await makeStoryboard({
        sessionId: context.sessionId,
        runId: context.runId,
        excerptText,
        memorySnapshotSummary,
        userInstructions
    }, {
        style: storyboardOptions?.style ?? config.pageStyle,
        pageSize: storyboardOptions?.pageSize ?? config.pageSize,
        temperature: storyboardOptions?.temperature,
        provider: storyboardOptions?.provider,
        model: storyboardOptions?.model
    });

    const { storyboard, provider, model } = storyboardResult;
    const resolvedPageSize = resolvePageSize(config.pageSize, storyboard.pageSize);
    if (resolvedPageSize !== config.pageSize) {
        logger.warn(
            { requested: config.pageSize, returned: storyboard.pageSize },
            "Storyboard page size differs from pipeline request"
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
        roles: storyboard.roles.map(role => role.name),
        provider,
        model
    }, "Storyboard created");

    return {
        storyboard,
        provider,
        model,
        resolvedPageSize,
        ...metrics
    };
}

export function buildPagePlansStage(storyboard, resolvedPageSize, panelTotal, logger, memorySummary) {
    const stylePrompt = resolveStylePrompt(storyboard.style);
    const pagePlans = buildPagePlans(storyboard, {
        stylePrompt,
        pageSize: resolvedPageSize,
        memorySummary
    });

    logger.debug({
        pageCount: pagePlans.length,
        totalPanels: panelTotal
    }, "Image prompts prepared");

    return pagePlans;
}

/**
 * 将输出目录规划在 /public/comics/<session>/runs/<run>，便于 Session 聚合。
 */
export async function ensureOutputDirectory(context) {
    const runDir = path.join(
        process.cwd(),
        "public",
        "comics",
        context.sessionSlug,
        "runs",
        context.runSlug
    );
    await fs.mkdir(runDir, { recursive: true });
    context.logger.info({
        directory: path.relative(process.cwd(), runDir)
    }, "Output directory ready");
    return runDir;
}

export async function generateArtifactsStage(pagePlans, resolvedPageSize, context, outputDir) {
    const { config, runId, logger } = context;
    return generatePageArtifacts({
        plans: pagePlans,
        runId,
        outputDir,
        pageSize: resolvedPageSize,
        pageImageCount: config.pageImageCount,
        sequentialPages: config.sequentialPages,
        parallelLimit: config.parallelLimit,
        logger
    });
}

export async function persistStoryboardStage(storyboard, resolvedPageSize, outputDir, context) {
    const serialisableStoryboard = ensureStoryboardHasSize(storyboard, resolvedPageSize);
    const storyboardFile = path.join(outputDir, "storyboard.json");
    await fs.writeFile(storyboardFile, JSON.stringify(serialisableStoryboard, null, 2), "utf8");
    const publicPath = toPublicPath(storyboardFile);
    context.logger.info({
        storyboardPath: publicPath
    }, "Storyboard JSON saved");
    return {
        storyboardPath: publicPath,
        absolutePath: storyboardFile
    };
}

export async function persistManifest(manifest, outputDir, context) {
    const manifestFile = path.join(outputDir, "manifest.json");
    await fs.writeFile(manifestFile, JSON.stringify(manifest, null, 2), "utf8");
    const publicPath = toPublicPath(manifestFile);
    context.logger.info({
        manifestPath: publicPath
    }, "Manifest saved");
    return {
        manifestPath: publicPath,
        absolutePath: manifestFile
    };
}

/**
 * 汇总全流程结果，组装返回给前端的响应对象。
 */
export function finalisePipeline(context, storyboardStageResult, pageArtifacts, extras = {}) {
    const { config, logger } = context;
    const {
        resolvedPageSize,
        pageCount,
        panelTotal,
        storyboard,
        provider: storyboardProvider,
        model: storyboardModelFromStage
    } = storyboardStageResult;

    const durations = {
        memoryMs: extras.durations?.memoryMs ?? null,
        scriptMs: extras.durations?.scriptMs ?? null,
        imageMs: extras.durations?.imageMs ?? null,
        totalMs: extras.durations?.totalMs ?? (Date.now() - context.startedAt)
    };

    const publicPageArtifacts = Array.isArray(pageArtifacts)
        ? pageArtifacts.map(artifact => {
            const cloneFile = file => {
                if (!file || typeof file !== "object") return null;
                const meta = file.meta;
                return {
                    path: file.path,
                    meta: meta && typeof meta === "object" ? { ...meta } : meta
                };
            };
            const pagePayload = artifact?.pagePlan?.page
                ? JSON.parse(JSON.stringify(artifact.pagePlan.page))
                : null;

            return {
                pageIndex: artifact?.pageIndex ?? null,
                files: Array.isArray(artifact?.files)
                    ? artifact.files.map(cloneFile).filter(Boolean)
                    : [],
                references: Array.isArray(artifact?.references)
                    ? artifact.references.filter(ref => typeof ref === "string" && ref.trim().length > 0)
                    : [],
                page: pagePayload
            };
        })
        : [];

    const storyboardModelName = typeof storyboardModelFromStage === "string" && storyboardModelFromStage.trim().length > 0
        ? storyboardModelFromStage.trim()
        : (typeof extras.storyboardModelName === "string" && extras.storyboardModelName.trim().length > 0
            ? extras.storyboardModelName.trim()
            : (typeof env.storyboard?.model === "string" && env.storyboard.model.trim().length > 0
                ? env.storyboard.model.trim()
                : (typeof storyboardProvider === "string" && storyboardProvider.trim().length > 0
                    ? storyboardProvider.trim()
                    : null)));

    const imageModelName = typeof extras.imageModelName === "string" && extras.imageModelName.trim().length > 0
        ? extras.imageModelName.trim()
        : env.doubao.imageModel;

    logger.info({
        ...durations,
        pageImageCount: config.pageImageCount,
        pageSize: resolvedPageSize,
        sequentialPages: config.sequentialPages
    }, "Comic pipeline finished");

    return {
        sessionId: context.sessionId,
        runId: context.runId,
        pages: pageCount,
        panels: panelTotal,
        pageStyle: storyboard.style,
        pageSize: resolvedPageSize,
        pageImageCount: config.pageImageCount,
        sequentialPages: config.sequentialPages,
        storyboardModel: storyboardModelName,
        imageModel: imageModelName,
        pageArtifacts: publicPageArtifacts,
        durations
    };
}

export async function runPipeline(input, rawOptions = {}) {
    const {
        sessionId,
        runId,
        excerptText,
        userInstructions,
        metadataUpdates,
        memoryProviderOptions,
        storyboardOptions,
        pipelineOptions
    } = normalisePipelineInput(input, rawOptions);

    if (!excerptText || !excerptText.trim()) {
        throw new Error("excerptText 不能为空");
    }

    const context = createPipelineContext({
        sessionId,
        runId,
        pipelineOptions
    });

    const memoryStage = await ingestMemoryStage({
        excerptText,
        userInstructions,
        metadataUpdates,
        memoryProviderOptions
    }, context);
    context.memory = {
        snapshotId: memoryStage.snapshot.id,
        snapshotSummary: memoryStage.snapshotSummary,
        extraction: memoryStage.extraction,
        updatedNotes: memoryStage.updatedNotes,
        excerptFingerprint: memoryStage.excerptFingerprint,
        durationMs: memoryStage.durationMs
    };

    const scriptStageStartedAt = Date.now();
    const storyboardStage = await generateStoryboardStage({
        excerptText,
        memorySnapshotSummary: context.memory.snapshotSummary,
        userInstructions,
        storyboardOptions
    }, context);
    const pagePlans = buildPagePlansStage(
        storyboardStage.storyboard,
        storyboardStage.resolvedPageSize,
        storyboardStage.panelTotal,
        context.logger,
        context.memory.snapshotSummary
    );
    const scriptStageDurationMs = Date.now() - scriptStageStartedAt;

    const runOutputDir = await ensureOutputDirectory(context);
    const imageStageStartedAt = Date.now();
    const pageArtifacts = await generateArtifactsStage(
        pagePlans,
        storyboardStage.resolvedPageSize,
        context,
        runOutputDir
    );
    const imageStageDurationMs = Date.now() - imageStageStartedAt;
    await persistStoryboardStage(
        storyboardStage.storyboard,
        storyboardStage.resolvedPageSize,
        runOutputDir,
        context
    );

    const manifest = buildManifest({
        context,
        storyboard: storyboardStage.storyboard,
        resolvedPageSize: storyboardStage.resolvedPageSize,
        storyboardModel: {
            provider: storyboardStage.provider,
            model: storyboardStage.model
        },
        snapshotId: context.memory.snapshotId,
        snapshotSummary: context.memory.snapshotSummary,
        pageArtifacts,
        durations: {
            memoryMs: context.memory.durationMs,
            scriptMs: scriptStageDurationMs,
            imageMs: imageStageDurationMs
        }
    });

    await persistManifest(manifest, runOutputDir, context);

    const totalDurationMs = Date.now() - context.startedAt;

    return finalisePipeline(context, storyboardStage, pageArtifacts, {
        durations: {
            memoryMs: context.memory.durationMs,
            scriptMs: scriptStageDurationMs,
            imageMs: imageStageDurationMs,
            totalMs: totalDurationMs
        },
        storyboardModelName: storyboardStage.model,
        imageModelName: env.doubao.imageModel
    });
}
