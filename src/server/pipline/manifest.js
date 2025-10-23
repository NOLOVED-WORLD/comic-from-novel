import { env } from "@/server/config/env";

/**
 * 生成可重放的 manifest，用于记录一次生成的所有关键参数与产物。
 */
export function buildManifest({
    context,
    storyboard,
    resolvedPageSize,
    storyboardModel,
    snapshotId,
    snapshotSummary,
    pageArtifacts,
    durations
}) {
    const pages = pageArtifacts.map(artifact => {
        const plan = artifact.pagePlan || {};
        const planIndex = Number.isInteger(plan.idx) ? plan.idx : null;
        return {
            page_index: artifact.pageIndex,
            plan_index: planIndex,
            prompt: plan.prompt ?? "",
            continuity: plan.continuityNote ?? "",
            storyboard_page_id: plan.page?.id ?? null,
            references: artifact.references,
            files: artifact.files.map(file => ({
                path: file.path,
                seed: file.meta?.seed ?? null,
                size: file.meta?.size ?? resolvedPageSize,
                meta: file.meta ?? null
            }))
        };
    });

    return {
        session_id: context.sessionId,
        session_slug: context.sessionSlug,
        run_id: context.runId,
        run_slug: context.runSlug,
        snapshot_id: snapshotId,
        created_at: Date.now(),
        storyboard_model: storyboardModel,
        image_model: env.doubao.imageModel,
        storyboard: {
            title: storyboard.title,
            page_style: storyboard.style,
            page_size: resolvedPageSize,
            page_count: storyboard.pages.length,
            panel_count: storyboard.pages.reduce((sum, page) => sum + page.panels.length, 0)
        },
        pipeline: {
            page_image_count: context.config.pageImageCount,
            sequential_pages: context.config.sequentialPages,
            parallel_limit: context.config.parallelLimit,
            durations
        },
        snapshot_summary: snapshotSummary,
        pages
    };
}
