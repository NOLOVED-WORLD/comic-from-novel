import path from "node:path";

const DEFAULT_PREVIEW_LENGTH = 200;
const PUBLIC_ROOT = path.join(process.cwd(), "public");

/**
 * 生成剧情片段的简短预览，用于日志记录或提示信息。
 */
export function previewExcerpt(excerptText, limit = DEFAULT_PREVIEW_LENGTH) {
    const raw = `${excerptText || ""}`;
    if (raw.length <= limit) return raw;
    return `${raw.slice(0, limit)} ...`;
}

/**
 * 确保分镜内所有页面都带上统一的尺寸标记，避免后续阶段遗漏。
 */
export function ensureStoryboardHasSize(storyboard, pageSize) {
    return {
        ...storyboard,
        pageSize,
        pages: storyboard.pages.map(page => ({
            ...page,
            size: pageSize
        }))
    };
}

/**
 * 统计分镜的分页数量与总分镜数，便于统一日志输出。
 */
export function calculateStoryboardMetrics(storyboard) {
    const pageCount = storyboard.pages.length;
    const panelTotal = storyboard.pages.reduce((sum, page) => sum + page.panels.length, 0);
    return { pageCount, panelTotal };
}

/**
 * 将任意字符串转为 slug，供文件路径与 manifest 中使用。
 */
export function toSlug(value, fallback) {
    const raw = `${value || ""}`.trim();
    if (!raw) return fallback;
    const slug = raw
        .replace(/[^\w\-]+/g, "-")
        .replace(/-{2,}/g, "-")
        .replace(/^-+|-+$/g, "")
        .toLowerCase();
    return slug || fallback;
}

/**
 * 统一整理 runPipeline 的入参，兼容老接口字符串形态与新版对象形态。
 */
export function normalisePipelineInput(input, rawOptions = {}) {
    if (typeof input === "string") {
        const {
            sessionId,
            session_id,
            runId,
            run_id,
            userInstructions,
            user_instructions,
            memoryMetadata,
            memory_metadata,
            memoryProviderOptions,
            storyboardProviderOptions,
            storyboardOptions,
            ...pipelineOptions
        } = rawOptions || {};

        return {
            sessionId: sessionId || session_id,
            excerptText: input,
            userInstructions: userInstructions || user_instructions,
            metadataUpdates: memoryMetadata || memory_metadata,
            memoryProviderOptions,
            storyboardOptions: storyboardOptions || storyboardProviderOptions,
            pipelineOptions
        };
    }

    if (input && typeof input === "object") {
        return {
            sessionId: input.sessionId,
            excerptText: input.excerptText || "",
            userInstructions: input.userInstructions,
            metadataUpdates: input.metadataUpdates,
            memoryProviderOptions: input.memoryProviderOptions,
            storyboardOptions: input.storyboardOptions,
            pipelineOptions: input.pipelineOptions ?? rawOptions
        };
    }

    throw new Error("runPipeline 需要字符串片段或配置对象作为输入");
}

/**
 * 将 public 目录下的绝对路径转换为可供前端访问的相对路径（以 / 开头）。
 */
export function toPublicPath(absolutePath) {
    if (!absolutePath || typeof absolutePath !== "string") {
        throw new Error("toPublicPath 需要合法的文件路径");
    }
    const relative = path.relative(PUBLIC_ROOT, absolutePath);
    if (!relative || relative.startsWith("..")) {
        throw new Error(`路径 ${absolutePath} 不在 public 目录下，无法转换为公开路径`);
    }
    return `/${relative.split(path.sep).join("/")}`;
}
