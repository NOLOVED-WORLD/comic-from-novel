import { DEFAULT_PAGE_SIZE, PageSizeSchema, StoryboardSchema } from "@/server/storyboard/schema";
import { env } from "@/server/config/env";
import { createChildLogger } from "@/server/lib/logger";
import { resolveStoryboardProvider } from "@/server/llm/providers/storyboardProvider";
import { buildStoryboardPrompt } from "@/server/storyboard/prompt";

const log = createChildLogger({ module: "storyboard.service" });

function stripNullFields(value) {
    if (Array.isArray(value)) {
        return value.map(stripNullFields);
    }

    if (value && typeof value === "object") {
        const result = {};
        for (const [key, child] of Object.entries(value)) {
            if (child !== null) {
                result[key] = stripNullFields(child);
            }
        }
        return result;
    }

    return value;
}

/**
 * 调用 LLM 生成分镜并进行严格校验，保证输出可被后续流水线消费。
 * @param {string} novel 完整小说/剧本文本。
 * @param {{style?:string,pageSize?:string,temperature?:number}} options 模型配置与目标参数。
 * @returns {Promise<import("@/server/storyboard/schema").StoryboardSchema>} 验证后的分镜对象。
 * @throws {Error} 当 LLM 输出不合规或校验失败时抛出。
 */
export async function generateStoryboard(novel, options = {}) {
    const {
        style = "manga-bw",
        pageSize = DEFAULT_PAGE_SIZE,
        temperature: temperatureOverride,
        ...providerOptions
    } = options;

    const resolvedPageSize = PageSizeSchema.parse(pageSize);
    const { system, user, meta } = buildStoryboardPrompt(novel, style, resolvedPageSize);
    const defaultTemperature = Number.isFinite(env.storyboard.temperature) ? env.storyboard.temperature : 0.4;
    const temperature = temperatureOverride ?? defaultTemperature;
    const { client, model, provider } = resolveStoryboardProvider(providerOptions);

    log.info({
        provider,
        model,
        style,
        pageSize: resolvedPageSize,
        temperature,
        novelLength: meta.novelLength,
        novelPreview: meta.novelPreview
    }, "Requesting storyboard from LLM provider");

    try {
        const response = await client.chat.completions.create({
            model,
            temperature,
            response_format: {type: "json_object"},
            messages: [{role: "system", content: system}, {role: "user", content: user}]
        });

        const message = response?.choices?.[0]?.message?.content || "{}";
        log.debug({
            finishReason: response?.choices?.[0]?.finish_reason,
            model: response?.model,
            usage: response?.usage,
            provider
        }, "Received storyboard metadata from provider");
        log.debug({ rawContent: message, provider }, "Storyboard raw content from provider");

        const json = stripNullFields(JSON.parse(message));
        const outlineCount = Array.isArray(json?.narrativeOutline) ? json.narrativeOutline.length : 0;
        const pageCountRaw = Array.isArray(json?.pages) ? json.pages.length : 0;

        if (outlineCount < 3) {
            const err = new Error(`LLM 返回的 narrativeOutline 只有 ${outlineCount} 条，低于最低要求 3 条，请检查提示词执行情况`);
            log.warn({ outlineCount, pageCount: pageCountRaw, provider, model }, "Storyboard outline too short");
            throw err;
        }

        if (pageCountRaw < 3) {
            const err = new Error(`LLM 返回的 pages 仅 ${pageCountRaw} 张，低于最低要求 3 张，请检查提示词执行情况`);
            log.warn({ outlineCount, pageCount: pageCountRaw, provider, model }, "Storyboard pages too few");
            throw err;
        }

        const storyboard = StoryboardSchema.parse({
            ...json,
            pageSize: json.pageSize ?? resolvedPageSize,
            pages: Array.isArray(json.pages)
                ? json.pages.map(page => ({
                    ...page,
                    size: page?.size ?? resolvedPageSize
                }))
                : json.pages
        });
        const pageCount = storyboard.pages.length;
        const panelCount = storyboard.pages.reduce((sum, page) => sum + page.panels.length, 0);
        log.info({ pageCount, panelCount, provider, model, pageSize: storyboard.pageSize }, "Storyboard parsed and validated");
        return storyboard;
    } catch (error) {
        log.error({ err: error, provider, model }, "Failed to generate storyboard");
        throw error;
    }
}

export const makeStoryboard = generateStoryboard;
