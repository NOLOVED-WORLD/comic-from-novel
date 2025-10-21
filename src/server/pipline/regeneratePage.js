import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { createChildLogger } from "@/server/lib/logger";
import { generatePageArtifacts } from "@/server/pipline/steps/generatePageArtifacts";
import { PageSchema, DEFAULT_PAGE_SIZE } from "@/server/storyboard/schema";
import { normaliseSize } from "@/server/pipline/options";

const RUN_DIR_PATTERN = /^\/?comics\/run-(\d+)(?:\/)?$/;

const ContextImageSchema = z.object({
    pageIndex: z.number().int().min(1),
    url: z.string().min(1)
});

const PagePlanSchema = z.object({
    idx: z.number().int().min(0),
    basePrompt: z.string().min(1),
    continuityNote: z.string().min(1),
    page: PageSchema
});

export const RegeneratePageRequestSchema = z.object({
    outDir: z.string().min(1),
    pagePlan: PagePlanSchema,
    pageImageCount: z.number().int().min(1).max(4).default(1),
    contextImages: z.array(ContextImageSchema).optional()
});

function resolveRunContext(outDir) {
    const match = RUN_DIR_PATTERN.exec(outDir);
    if (!match) {
        throw new Error("outDir 必须形如 /comics/run-<编号>");
    }
    const runId = Number.parseInt(match[1], 10);
    if (!Number.isFinite(runId) || runId <= 0) {
        throw new Error("outDir 中的 runId 无效");
    }
    const relative = `comics/run-${runId}`;
    const absolute = path.join(process.cwd(), "public", relative);
    return {
        runId,
        absoluteOutDir: absolute,
        publicOutDir: `/${relative}`
    };
}

function selectReferenceImages(contextImages, targetIndex) {
    if (!Array.isArray(contextImages) || contextImages.length === 0) return [];
    const valid = contextImages
        .filter(item => Number.isInteger(item.pageIndex) && item.pageIndex > 0 && typeof item.url === "string" && item.url.trim().length > 0)
        .map(item => ({
            pageIndex: item.pageIndex,
            url: item.url.trim()
        }));
    if (valid.length === 0) return [];

    const previous = valid
        .filter(item => item.pageIndex < targetIndex)
        .sort((a, b) => b.pageIndex - a.pageIndex)[0];
    const next = valid
        .filter(item => item.pageIndex > targetIndex)
        .sort((a, b) => a.pageIndex - b.pageIndex)[0];

    const references = [];
    if (previous) references.push({ url: previous.url });
    if (next && references.length < 2) references.push({ url: next.url });
    return references;
}

async function updateStoryboardFile({
    absoluteOutDir,
    publicOutDir,
    pagePlan,
    logger
}) {
    const storyboardFile = path.join(absoluteOutDir, "storyboard.json");
    let raw;
    try {
        raw = await fs.readFile(storyboardFile, "utf8");
    } catch (err) {
        if (err?.code === "ENOENT") {
            throw new Error("未找到 storyboard.json，无法同步更新剧本");
        }
        throw err;
    }

    let storyboard;
    try {
        storyboard = JSON.parse(raw);
    } catch (err) {
        throw new Error("无法解析 storyboard.json，更新剧本失败");
    }

    if (!Array.isArray(storyboard?.pages)) {
        throw new Error("现有 storyboard.json 缺少 pages 字段");
    }

    const targetIndex = pagePlan.idx;
    if (!storyboard.pages[targetIndex]) {
        throw new Error(`storyboard.json 不包含第 ${targetIndex + 1} 页`);
    }

    const resolvedSize = normaliseSize(pagePlan.page?.size) ?? storyboard.pages[targetIndex].size ?? DEFAULT_PAGE_SIZE;
    storyboard.pages[targetIndex] = {
        ...storyboard.pages[targetIndex],
        ...pagePlan.page,
        size: resolvedSize
    };

    await fs.writeFile(storyboardFile, JSON.stringify(storyboard, null, 2));

    const storyboardPath = path.posix.join(publicOutDir, "storyboard.json");
    logger.debug({ storyboardPath }, "Storyboard page updated after regeneration");

    return {
        storyboard,
        storyboardPath
    };
}

export async function regeneratePageImage(params, options = {}) {
    const { skipValidation = false } = options;
    const parsed = skipValidation
        ? params
        : RegeneratePageRequestSchema.parse(params);
    const { runId, absoluteOutDir, publicOutDir } = resolveRunContext(parsed.outDir);

    const logger = createChildLogger({
        module: "pipeline.regenerate",
        runId,
        pageIndex: parsed.pagePlan.idx + 1
    });

    await fs.mkdir(absoluteOutDir, { recursive: true });

    const references = selectReferenceImages(parsed.contextImages ?? [], parsed.pagePlan.idx + 1);
    const pageSize = normaliseSize(parsed.pagePlan.page?.size) ?? DEFAULT_PAGE_SIZE;

    const startedAt = Date.now();
    const [artifact] = await generatePageArtifacts({
        plans: [{
            ...parsed.pagePlan,
            references
        }],
        runId,
        outDir: absoluteOutDir,
        pageSize,
        pageImageCount: parsed.pageImageCount,
        sequentialPages: true,
        parallelLimit: 1,
        logger
    });
    const imageDurationMs = Date.now() - startedAt;

    const storyboardUpdate = await updateStoryboardFile({
        absoluteOutDir,
        publicOutDir,
        pagePlan: parsed.pagePlan,
        logger
    });

    logger.info({
        references: references.map(ref => ref.url),
        durationMs: imageDurationMs
    }, "Page regenerated");

    return {
        outDir: publicOutDir,
        pagePlan: parsed.pagePlan,
        pageArtifact: artifact,
        storyboardPath: storyboardUpdate.storyboardPath,
        durations: {
            imageMs: imageDurationMs,
            totalMs: imageDurationMs
        }
    };
}
