import { DEFAULT_PAGE_SIZE, PageSizeSchema } from "@/server/storyboard/schema";

const EXCERPT_MAX_CHARS = 12_000;

function buildSystemPrompt(pageSize) {
    return [
        "你是漫画分镜编剧，需要基于既有世界观记忆与最新片段编写本轮分镜。",
        "严格按照 StoryboardSchema 输出 JSON，不要解释，不要额外字段。",
        `StoryboardSchema = {
  "title": string,
  "logline": string,
  "premise": string,
  "tone": string,
  "themes": string[],
  "style": "manga-bw" | "manga-color" | "cartoon" | "watercolor",
  "roles": Role[],
  "narrativeOutline": NarrativeBeat[],
  "layout": "vertical-scroll",
  "pageSize": "${pageSize}",
  "pages": Page[]
}`,
        `Role = {
  "name": string,
  "role": string,
  "appearance": {
    "physique": string,
    "features": string,
    "attire": string,
    "palette": string
  },
  "personality": {
    "traits": string[],
    "motivations": string,
    "conflict": string,
    "voice": string
  },
  "goal": string,
  "backstory": string,
  "relationships": [{"target": string, "dynamic": string}],
  "notableItems"?: string,
  "visualCard": string
}`,
        `NarrativeBeat = {
  "id": string,
  "title": string,
  "summary": string,
  "conflict": string,
  "outcome": string,
  "pageIds": string[]
}`,
        `Page = {
  "id": string,
  "beatId": string,
  "title": string,
  "summary": string,
  "timeline": string,
  "layout": string,
  "mood": string,
  "continuity": {"fromPrevious": string, "toNext": string},
  "size": "${pageSize}",
  "panels": Panel[]
}`,
        `Panel = {
  "id": string,
  "beatId": string,
  "shot": "ECU" | "CU" | "MCU" | "MS" | "FS" | "WS" | "OTS" | "BirdsEye" | "LowAngle" | "DutchAngle",
  "focus": string,
  "setting": {
    "time": string,
    "location": string,
    "environment": string,
    "lighting": string,
    "weather"?: string,
    "props"?: string
  },
  "camera": {
    "angle": string,
    "movement": string,
    "framing": string
  },
  "action": string,
  "characters": PanelCharacter[],
  "dialogue": Dialogue[],
  "narration"?: string,
  "transition": {"fromPrevious": string, "toNext": string}
}`,
        `PanelCharacter = {
  "name": string,
  "pose": string,
  "expression": string,
  "interaction": string,
  "focus"?: string
}`,
        `Dialogue = {"who": string, "text": string}`,
        "themes 输出 2~4 个关键词；personality.traits 保持 3~5 个关键词；visualCard 使用 6~12 个英文关键词用逗号分隔。",
        "必须复用记忆快照中的角色外观、称谓、关系与既有长期事实；若片段提供新增细节，请在 synopsis/continuity 中说明新增点，但不得与快照冲突。",
        "Page.timeline / Page.layout / Page.mood 用充足中文描述页面的阅读节奏与氛围；continuity 描述上一页/下一页的衔接。",
        "Panel.setting.*、Panel.action、Panel.camera 需给出细腻中文描写；Panel.transition 描述前后镜的转换方式；对白完整保留原文，旁白统一写入 Panel.narration 且使用「【旁白】……」样式。",
        "输出 JSON：{title, logline, premise, tone, themes, style, roles, narrativeOutline, layout, pageSize, pages}，不得出现 null。"
    ];
}

function serialiseSummary(summary) {
    if (!summary) return "{}";
    try {
        return JSON.stringify(summary);
    } catch (err) {
        return "{}";
    }
}

export function buildStoryboardPrompt({
    sessionId,
    runId,
    excerptText,
    style = "manga-bw",
    pageSize = DEFAULT_PAGE_SIZE,
    memorySnapshotSummary,
    userInstructions
}) {
    const resolvedPageSize = PageSizeSchema.parse(pageSize);
    const excerpt = `${excerptText || ""}`;
    const truncatedExcerpt = excerpt.slice(0, EXCERPT_MAX_CHARS);
    const memoryJson = serialiseSummary(memorySnapshotSummary);

    const userPrompt = [
        `session_id: ${sessionId}`,
        `run_id: ${runId}`,
        `style: ${style}`,
        `page_size: ${resolvedPageSize}`,
        `memory_snapshot_summary: ${memoryJson}`,
        userInstructions ? `user_instructions: ${userInstructions}` : null,
        `excerpt_text (截断至 ${EXCERPT_MAX_CHARS} 字符):`,
        truncatedExcerpt || "(无片段)",
        "----",
        "请依据 memory_snapshot_summary 所描述的长期事实与视觉锚点，结合 excerpt_text，生成本轮分镜。",
        "若 excerpt_text 中没有新增剧情，可补写承上启下的过渡，但仍需保持画面充实。",
        "若出现新角色或设定，请在 narrativeOutline 与 pages.summary 中说明其与既有设定的关联，为后续记忆整理提供线索。"
    ].filter(Boolean).join("\n");

    return {
        system: buildSystemPrompt(resolvedPageSize).join("\n"),
        user: userPrompt,
        meta: {
            excerptLength: excerpt.length,
            excerptPreview: excerpt.slice(0, 200),
            truncatedLength: truncatedExcerpt.length,
            style,
            pageSize: resolvedPageSize
        }
    };
}
