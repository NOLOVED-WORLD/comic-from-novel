import { env } from "@/server/config/env";
import { createChildLogger } from "@/server/lib/logger";
import { buildMemoryExtractionPrompt } from "@/server/memory/prompt";
import {
    calculateExcerptFingerprint,
    getLatestSnapshotSummary,
    updateMemoryWithExtraction
} from "@/server/memory/store";
import { MemoryExtractionResultSchema } from "@/server/memory/schema";
import { resolveMemoryProvider } from "@/server/llm/providers/memoryProvider";

const log = createChildLogger({ module: "memory.service" });

function safeJsonParse(raw) {
    try {
        return JSON.parse(raw);
    } catch (err) {
        log.error({ err }, "解析记忆提取结果失败，将返回空结构");
        return {};
    }
}

/**
 * 调用 LLM 根据最新片段抽取候选记忆笔记。
 * @param {object} params
 * @param {string} params.sessionId 当前会话 ID
 * @param {string} params.runId 本次生成的 run ID
 * @param {string} params.excerptText 小说片段正文
 * @param {object} params.previousSnapshotSummary 上一次记忆快照摘要
 * @param {string} [params.userInstructions] 额外生成指令
 * @param {object} [params.providerOptions] LLM 提供方的覆盖配置
 */
export async function extractMemoryCandidates({
    sessionId,
    runId,
    excerptText,
    previousSnapshotSummary,
    userInstructions,
    providerOptions = {}
}) {
    const trimmedExcerpt = `${excerptText || ""}`.trim();
    if (!trimmedExcerpt) {
        return MemoryExtractionResultSchema.parse({});
    }

    const { system, user } = buildMemoryExtractionPrompt({
        sessionId,
        runId,
        excerptText: trimmedExcerpt,
        previousSnapshotSummary,
        userInstructions
    });

    const { client, model, provider } = resolveMemoryProvider(providerOptions);
    const defaultTemperature = Number.isFinite(env.memory.temperature) ? env.memory.temperature : 0.2;
    const temperature = Number.isFinite(providerOptions.temperature)
        ? providerOptions.temperature
        : defaultTemperature;

    log.info({
        provider,
        model,
        sessionId,
        runId
    }, "Request LLM for memory extraction");

    try {
        const response = await client.chat.completions.create({
            model,
            temperature,
            response_format: { type: "json_object" },
            messages: [
                { role: "system", content: system },
                { role: "user", content: user }
            ],
            max_tokens: 32 * 1024
        });

        const message = response?.choices?.[0]?.message?.content ?? "{}";
        log.debug({
            provider,
            model,
            finishReason: response?.choices?.[0]?.finish_reason,
            usage: response?.usage
        }, "记忆抽取 LLM 响应元数据");
        log.trace({ provider, raw: message }, "记忆抽取 LLM 返回原始 JSON");

        const parsed = safeJsonParse(message);
        return MemoryExtractionResultSchema.parse(parsed);
    } catch (err) {
        log.error({ err, sessionId, runId }, "记忆抽取失败，返回空结构");
        return MemoryExtractionResultSchema.parse({});
    }
}

/**
 * 将片段写入记忆：抽取笔记 → 合并存储 → 生成最新快照。
 * @param {object} params
 * @param {string} params.sessionId 当前会话 ID
 * @param {string} params.runId 本次流水线 run ID
 * @param {string} params.excerptText 小说片段正文
 * @param {string} [params.userInstructions] 对 LLM 的额外指令
 * @param {object} [params.metadataUpdates] 会话元数据增量更新
 * @param {object} [params.providerOptions] 记忆抽取 LLM 配置
 */
export async function ingestExcerptToMemory({
    sessionId,
    runId,
    excerptText,
    userInstructions,
    metadataUpdates,
    providerOptions
}) {
    const fingerprint = calculateExcerptFingerprint(excerptText);
    const previousSummary = await getLatestSnapshotSummary(sessionId);
    const extraction = await extractMemoryCandidates({
        sessionId,
        runId,
        excerptText,
        previousSnapshotSummary: previousSummary,
        userInstructions,
        providerOptions
    });

    const result = await updateMemoryWithExtraction({
        sessionId,
        extraction,
        excerptFingerprint: fingerprint,
        runId,
        reason: "memory-ingest",
        metadataUpdates
    });

    return {
        ...result,
        extraction,
        previousSummary,
        excerptFingerprint: fingerprint
    };
}
