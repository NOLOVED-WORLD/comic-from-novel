import { MemorySnapshotSummarySchema } from "@/server/memory/schema";

const EXCERPT_PREVIEW_LIMIT = 6000;

function serialiseSummary(summary) {
    if (!summary) return "{}";
    const parsed = MemorySnapshotSummarySchema.partial().parse(summary);
    return JSON.stringify(parsed, null, 2);
}

export function buildMemoryExtractionPrompt({
    sessionId,
    runId,
    excerptText,
    previousSnapshotSummary,
    userInstructions
}) {
    const trimmedExcerpt = `${excerptText || ""}`.trim().slice(0, EXCERPT_PREVIEW_LIMIT);
    const summaryJson = previousSnapshotSummary ? serialiseSummary(previousSnapshotSummary) : "{}";

    const systemPrompt = [
        "你是一个漫画剧情记忆整理助手，负责从最新片段中提炼可长期复用的设定，并保持与既有记忆一致。",
        "请用严格的 JSON（UTF-8，无注释）回复，结构如下：",
        `{
  "characters": Array<{
    "name": string,
    "role"?: string,
    "synopsis": string,
    "visualCard"?: string,
    "appearance"?: {
      "physique"?: string,
      "features"?: string,
      "attire"?: string,
      "palette"?: string
    },
    "personality"?: {
      "traits"?: string[],
      "motivations"?: string,
      "conflict"?: string,
      "voice"?: string
    },
    "relationships"?: Array<{ "target": string, "dynamic": string }>,
    "notableItems"?: string,
    "tags"?: string[],
    "evidence"?: string,
    "confidence"?: number
  }>,
  "events": Array<{ "id": string, "title": string, "summary": string, "tags"?: string[], "evidence"?: string, "confidence"?: number }>,
  "world": Array<{ "name": string, "description": string, "tags"?: string[], "evidence"?: string, "confidence"?: number }>,
  "style": Array<{ "label": string, "description": string, "tags"?: string[], "evidence"?: string, "confidence"?: number }>,
  "notes": Array<{ "title": string, "summary": string, "tags"?: string[], "evidence"?: string, "confidence"?: number }>
}`,
        "characters 用于描述登场角色的外观、人设与视觉锚点；events 用于重大剧情或设定变化；world 描述世界观、阵营、地理或规则；style 记录画面风格锚点；notes 可放置其它重要但暂未归类的信息。",
        "若发现与既有记忆冲突，请在 synopsis/summary 内说明差异并用合理理由解释是新增情节、补充信息或需要评审的冲突提示，不要直接覆盖。",
        "confidence 取值 0~1，用于提示置信度；不确定时可留空。",
        "确保字符串使用双引号，不要输出 Markdown、注释或多余文本。"
    ].join("\n");

    const userPrompt = [
        `session_id: ${sessionId}`,
        `run_id: ${runId}`,
        previousSnapshotSummary
            ? `memory_snapshot_summary: ${summaryJson}`
            : "memory_snapshot_summary: {}",
        userInstructions ? `user_instructions: ${userInstructions}` : null,
        "excerpt_text:",
        trimmedExcerpt || "(空)",
        "----",
        "请根据 excerpt_text 抽取新增或被强化的记忆。如果 excerpt_text 为重复内容，可返回空数组。",
        "输出请严格遵循 JSON 模式。"
    ].filter(Boolean).join("\n");

    return {
        system: systemPrompt,
        user: userPrompt
    };
}

