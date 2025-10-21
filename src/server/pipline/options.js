import { env } from "@/server/config/env";
import { DEFAULT_PAGE_SIZE } from "@/server/storyboard/schema";

const sizePattern = /^\d+\s*[xX]\s*\d+$/;

// 尺寸字段统一转为形如 "宽x高" 的小写字符串，便于后续比较。
export function normaliseSize(value) {
    if (!value) return undefined;
    const raw = `${value}`.trim();
    if (sizePattern.test(raw)) {
        const [width, height] = raw.split(/[xX]/).map(part => part.trim());
        return `${width}x${height}`;
    }
    return raw.toLowerCase();
}

export function resolvePageSize(preferredSize, storyboardSize) {
    const requested = normaliseSize(preferredSize);
    const storyboardResolved = normaliseSize(storyboardSize);
    return storyboardResolved ?? requested ?? normaliseSize(env.doubao?.defaultSize) ?? DEFAULT_PAGE_SIZE;
}

/**
 * 标准化流水线配置，防止前端传入异常值影响执行。
 * @param {object} options 调用方传入的原始配置。
 * @returns {{pageStyle:string,pageImageCount:number,pageSize:string,sequentialPages:boolean,parallelLimit:number}}
 */
export function resolvePipelineConfig(options = {}) {
    const {
        pageStyle = "manga-bw",
        pageImageCount = 1,
        pageSize,
        sequentialPages = false,
        parallelLimit = 6
    } = options;

    const safeImageCount = Number.isFinite(pageImageCount) && pageImageCount > 0 ? Math.floor(pageImageCount) : 1;
    const safeParallelLimit = Number.isFinite(parallelLimit) && parallelLimit > 0 ? Math.floor(parallelLimit) : 6;

    return {
        pageStyle,
        pageImageCount: safeImageCount,
        pageSize: normaliseSize(pageSize) ?? normaliseSize(env.doubao?.defaultSize) ?? DEFAULT_PAGE_SIZE,
        sequentialPages: Boolean(sequentialPages),
        parallelLimit: safeParallelLimit
    };
}
