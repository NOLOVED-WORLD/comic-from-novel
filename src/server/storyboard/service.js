import { ZodError } from "zod";
import { DEFAULT_PAGE_SIZE, PageSizeSchema, StoryboardSchema } from "@/server/storyboard/schema";
import { env } from "@/server/config/env";
import { createChildLogger } from "@/server/lib/logger";
import { resolveStoryboardProvider } from "@/server/llm/providers/storyboardProvider";
import { buildStoryboardPrompt } from "@/server/storyboard/prompt";

const log = createChildLogger({ module: "storyboard.service" });
const MAX_SCHEMA_RETRIES = 3;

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

function normaliseStoryboardInput(input) {
    if (typeof input === "string") {
        return {
            sessionId: "legacy-session",
            runId: `legacy-${Date.now()}`,
            excerptText: input,
            memorySnapshotSummary: undefined,
            userInstructions: undefined
        };
    }
    if (!input || typeof input !== "object") {
        throw new Error("generateStoryboard 需要提供 excerptText 或配置对象");
    }
    return {
        sessionId: input.sessionId || "session-temp",
        runId: input.runId || `run-${Date.now()}`,
        excerptText: input.excerptText || "",
        memorySnapshotSummary: input.memorySnapshotSummary,
        userInstructions: input.userInstructions
    };
}

/**
 * 调用 LLM 生成分镜并进行严格校验，保证输出可被后续流水线消费。
 * @param {object|string} payload 当为字符串时视作整篇小说文本；建议传入对象以携带 session/run 信息。
 * @param {{style?:string,pageSize?:string,temperature?:number,provider?:string,model?:string}} options 模型配置与目标参数。
 * @returns {Promise<{storyboard:import("@/server/storyboard/schema").StoryboardSchema,provider:string,model:string,promptMeta:object}>}
 * @throws {Error} 当 LLM 输出不合规或校验失败时抛出。
 */
export async function generateStoryboard(payload, options = {}) {
    const {
        sessionId,
        runId,
        excerptText,
        memorySnapshotSummary,
        userInstructions
    } = normaliseStoryboardInput(payload);

    const {
        style = "manga-bw",
        pageSize = DEFAULT_PAGE_SIZE,
        temperature: temperatureOverride,
        ...providerOptions
    } = options;

    const resolvedPageSize = PageSizeSchema.parse(pageSize);
    const { system, user, meta } = buildStoryboardPrompt({
        sessionId,
        runId,
        excerptText,
        style,
        pageSize: resolvedPageSize,
        memorySnapshotSummary,
        userInstructions
    });
    const defaultTemperature = Number.isFinite(env.storyboard.temperature) ? env.storyboard.temperature : 0.4;
    const temperature = temperatureOverride ?? defaultTemperature;
    const { client, model, provider } = resolveStoryboardProvider(providerOptions);

    log.info({
        provider,
        model,
        style,
        pageSize: resolvedPageSize,
        temperature,
        sessionId,
        runId,
        excerptLength: meta.excerptLength,
        excerptPreview: meta.excerptPreview
    }, "Requesting storyboard from LLM provider");

    for (let attempt = 1; attempt <= MAX_SCHEMA_RETRIES; attempt++) {
        try {
            const response = await client.chat.completions.create({
                model,
                temperature,
                response_format: { type: "json_object" },
                messages: [{ role: "system", content: system }, { role: "user", content: user }],
                max_tokens: 32 * 1024
            });

            const message = response?.choices?.[0]?.message?.content || "{}";
            log.debug({
                finishReason: response?.choices?.[0]?.finish_reason,
                model: response?.model,
                usage: response?.usage,
                provider,
                attempt
            }, "Received storyboard metadata from provider");
            log.debug({
                provider,
                sessionId,
                runId,
                attempt,
                rawContent: message
            }, "Storyboard raw content from provider");

            const json = stripNullFields(JSON.parse(message));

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
            log.info({
                pageCount,
                panelCount,
                provider,
                model,
                pageSize: storyboard.pageSize,
                sessionId,
                runId,
                attempt
            }, "Storyboard parsed and validated");
            return {
                storyboard,
                provider,
                model,
                promptMeta: meta
            };
        } catch (error) {
            const isSchemaError = error instanceof ZodError;
            const remainingRetries = MAX_SCHEMA_RETRIES - attempt;
            if (isSchemaError && remainingRetries > 0) {
                log.warn({
                    err: error,
                    provider,
                    model,
                    sessionId,
                    runId,
                    attempt,
                    remainingRetries
                }, "Storyboard schema validation failed, retrying with a new completion");
                continue;
            }
            log.error({
                err: error,
                provider,
                model,
                sessionId,
                runId,
                attempt
            }, "Failed to generate storyboard");
            throw error;
        }
    }
}

export const makeStoryboard = generateStoryboard;
