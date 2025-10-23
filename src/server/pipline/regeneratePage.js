import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { createChildLogger } from "@/server/lib/logger";
import { generatePageArtifacts } from "@/server/pipline/steps/generatePageArtifacts";
import { buildPagePlans } from "@/server/pipline/pagePrompts";
import { PageSchema, DEFAULT_PAGE_SIZE } from "@/server/storyboard/schema";
import { normaliseSize } from "@/server/pipline/options";
import { resolveStylePrompt } from "@/server/pipline/styles";
import { toSlug } from "@/server/pipline/utils";
import { resolveSessionSlug } from "@/server/session/slug";

const ContextImageSchema = z.object({
    pageIndex: z.number().int().min(1),
    url: z.string().min(1)
});

export const RegeneratePageRequestSchema = z.object({
    sessionId: z.string().min(1),
    runId: z.string().min(1),
    pageIndex: z.number().int().min(1),
    page: PageSchema,
    pageImageCount: z.number().int().min(1).max(4).default(1),
    contextImages: z.array(ContextImageSchema).optional()
});

function resolveRunContext(sessionId, runId) {
    const sessionSlug = resolveSessionSlug(sessionId);
    const runSlug = toSlug(runId, runId);
    const absolute = path.join(process.cwd(), "public", "comics", sessionSlug, "runs", runSlug);
    const publicPath = path.posix.join("/comics", sessionSlug, "runs", runSlug);
    return {
        sessionSlug,
        runId: runSlug,
        dir: absolute,
        url: publicPath
    };
}

async function readJsonFile(filePath) {
    try {
        const raw = await fs.readFile(filePath, "utf8");
        return JSON.parse(raw);
    } catch (err) {
        if (err?.code === "ENOENT") return null;
        throw err;
    }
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

export async function regeneratePageImage(params, options = {}) {
    const { skipValidation = false } = options;
    const parsed = skipValidation
        ? params
        : RegeneratePageRequestSchema.parse(params);
    const { dir, url } = resolveRunContext(parsed.sessionId, parsed.runId);

    const logger = createChildLogger({
        module: "pipeline.regenerate",
        runId: parsed.runId,
        pageIndex: parsed.pageIndex
    });

    await fs.mkdir(dir, { recursive: true });

    const storyboardPath = path.join(dir, "storyboard.json");
    const storyboard = await readJsonFile(storyboardPath);
    if (!storyboard || !Array.isArray(storyboard.pages)) {
        throw new Error("未找到有效的 storyboard.json，无法重新生成页面");
    }

    const targetIndex = parsed.pageIndex - 1;
    if (!storyboard.pages[targetIndex]) {
        throw new Error(`storyboard.json 不包含第 ${parsed.pageIndex} 页`);
    }

    const resolvedPageSize = normaliseSize(parsed.page?.size)
        ?? normaliseSize(storyboard.pageSize)
        ?? DEFAULT_PAGE_SIZE;

    storyboard.pages[targetIndex] = {
        ...parsed.page,
        size: resolvedPageSize
    };
    if (storyboard.pageSize !== resolvedPageSize) {
        storyboard.pageSize = resolvedPageSize;
    }

    const manifestPath = path.join(dir, "manifest.json");
    const manifest = await readJsonFile(manifestPath);
    const memorySummary = manifest?.snapshot_summary;

    const stylePrompt = resolveStylePrompt(storyboard.style);
    const pagePlans = buildPagePlans(storyboard, {
        stylePrompt,
        pageSize: resolvedPageSize,
        memorySummary
    });
    const rebuiltPlan = pagePlans[targetIndex];
    if (!rebuiltPlan) {
        throw new Error("无法根据最新剧本构建页面计划");
    }

    const references = selectReferenceImages(parsed.contextImages ?? [], parsed.pageIndex);
    const planWithReferences = {
        ...rebuiltPlan,
        references
    };

    const startedAt = Date.now();
    const [artifact] = await generatePageArtifacts({
        plans: [planWithReferences],
        runId: parsed.runId,
        outputDir: dir,
        pageSize: resolvedPageSize,
        pageImageCount: parsed.pageImageCount,
        sequentialPages: true,
        parallelLimit: 1,
        logger
    });
    const imageDurationMs = Date.now() - startedAt;

    await fs.writeFile(storyboardPath, JSON.stringify(storyboard, null, 2));
    logger.debug({ storyboardPath: path.posix.join(url, "storyboard.json") }, "Storyboard updated after page regeneration");

    if (manifest && Array.isArray(manifest.pages)) {
        const manifestPage = manifest.pages.find(pageEntry => pageEntry.page_index === parsed.pageIndex);
        if (manifestPage) {
            manifestPage.prompt = artifact.pagePlan?.prompt ?? manifestPage.prompt;
            manifestPage.continuity = artifact.pagePlan?.continuityNote ?? manifestPage.continuity;
            manifestPage.references = artifact.references;
            manifestPage.files = artifact.files.map(file => ({
                path: file.path,
                seed: file.meta?.seed ?? null,
                size: file.meta?.size ?? resolvedPageSize,
                meta: file.meta ?? null
            }));
        }
        await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));
    }

    const publicPage = JSON.parse(JSON.stringify(storyboard.pages[targetIndex]));
    const sanitizedArtifact = {
        pageIndex: artifact.pageIndex,
        files: artifact.files.map(file => ({
            path: file.path,
            meta: file.meta && typeof file.meta === "object" ? { ...file.meta } : file.meta
        })),
        references: artifact.references,
        page: publicPage
    };

    logger.info({
        references: references.map(ref => ref.url),
        durationMs: imageDurationMs
    }, "Page regenerated");

    return {
        sessionId: parsed.sessionId,
        runId: parsed.runId,
        pageIndex: parsed.pageIndex,
        page: publicPage,
        pageArtifact: sanitizedArtifact,
        durations: {
            imageMs: imageDurationMs,
            totalMs: imageDurationMs
        }
    };
}
