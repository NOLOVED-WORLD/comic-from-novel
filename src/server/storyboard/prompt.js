import { DEFAULT_PAGE_SIZE, PageSizeSchema } from "@/server/storyboard/schema";

const NOVEL_MAX_CHARS = 10_000;

// 固定系统提示，确保模型输出遵循 schema 且与目标页面尺寸一致。
function buildSystemPrompt(pageSize) {
    return [
        "你是漫画分镜编剧。",
        "严格按照 StoryboardSchema 输出 JSON，不要解释，不要多余字段。",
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
        "Page.timeline / Page.layout / Page.mood 使用充足的中文句子描述页面的阅读节奏、镜头排布与氛围；continuity 描述本页与前一页、后一页的联动。",
        "Panel.setting.* 与 Panel.action 需提供充分的中文细节描写环境氛围和人物动作；Panel.transition 描述与前后分镜的衔接方式。",
        "narrativeOutline 建议输出 3~6 条记录，不强制有大量剧情需要很多剧情段，并确保与 pages 的数量协调；条目过少时应合理拆分剧情补足。",
        "pages 数量需根据小说篇幅自适应，通常 3~6 张页面即可覆盖节奏，若剧情需要可增减；切记考虑后续图片生成模型的逐页尺寸规划与视觉连贯性。",
        "旁白必须写入 Panel.narration，统一使用「【旁白】……」样式，细致交代情绪、环境或人物心理；不得放入 dialogue。",
        "对白必须完整保留原作台词，写入 Panel.dialogue，格式为 {\"who\": \"角色\", \"text\": \"对白内容\"} 并保持对白语气，便于气泡渲染。",
        "所有字符串使用双引号，枚举值必须来自给定集合；无对白时 dialogue 输出空数组。"
    ];
}

/**
 * 组合系统与用户提示词，引导 LLM 产出符合 schema 的分镜 JSON。
 * @param {string} novel 原始小说文本。
 * @param {string} style 目标漫画风格，用于提示词与 schema。
 * @param {string} pageSize 目标页面尺寸，形如 `1080x5400`。
 * @returns {{system:string,user:string,meta:object}} 供 LLM 调用使用的提示词与元数据。
 */
export function buildStoryboardPrompt(novel, style = "manga-bw", pageSize = DEFAULT_PAGE_SIZE) {
    const resolvedPageSize = PageSizeSchema.parse(pageSize);
    const normalizedNovel = `${novel || ""}`;
    const truncatedNovel = normalizedNovel.slice(0, NOVEL_MAX_CHARS);

    const userPrompt = `
【小说】（截断到 ${NOVEL_MAX_CHARS} 字符内）
${truncatedNovel}

- 输出 title/logline/premise/tone/themes，总结故事核心、氛围与主题关键词（themes 取 2~4 个中文词）。
- layout 固定为 "vertical-scroll"，pageSize 固定为 "${resolvedPageSize}"。
- 生成 pages：每页代表一张 ${resolvedPageSize} 的漫画页面。尺寸可能是纵向或横向，需要根据提供的 pageSize 调整构图与阅读节奏。页数根据剧情与画面节奏自适应安排，通常 3~6 张即可，但可按实际需要增减；Page.summary/timeline/layout/mood 需要完整段落描述，说明阅读节奏、镜头排布、情绪氛围，并明确每个 panel 的时序衔接；continuity.fromPrevious 可写 "开场"、"承接上一页 XXX" 等，toNext 描述下一页的悬念或收束，确保后续图像生成时能匹配这一尺寸与节奏。
- 生成 roles：name 使用便于识别的名字，role 描述故事职能；appearance 字段需细化体态、五官特征、服装道具、色彩；personality 的 traits 提供 3~5 个中文或英文关键词，motivation/conflict/voice 用完整句；goal 和 backstory 至少两句；relationships 如无可以输出 []；visualCard 用 6~12 个英文关键词概括外形与服饰。
- 创建 narrativeOutline：建议 3~6 个节奏段，按剧情发展依次列出，summary/conflict/outcome 各用至少两句中文，pageIds 列出关联的页 id（按照阅读顺序）。
- pages 内的 panels：panel id 使用 "panel-1" 形式并全局唯一；beatId 必须引用 narrativeOutline 的 id；focus 描述镜头主要关注点；setting/time/location/environment/lighting/weather/props 以具体细节写成充足的中文句子；camera 描写镜头角度、运动、构图；action 用充足的中文说明人物行为与情绪转折，确保匹配 page.timeline；characters 阵列列出所有出镜角色及姿态、表情、互动；transition 描述上一格与下一格的过渡（同页第一格 fromPrevious 可写 "本页开场..."，最后一格 toNext 可写 "翻页至..."）；dialogue 必须覆盖小说中所有对白，按 {"who": "...", "text": "..."} 输出用于气泡渲染；narration 仅用于旁白并统一使用「【旁白】……」样式。
- style=${style}
- 严禁输出图片中文字；文字由前端气泡叠加。
- 输出 JSON：{title, logline, premise, tone, themes, style, roles, narrativeOutline, layout, pageSize, pages}
`;

    return {
        system: buildSystemPrompt(resolvedPageSize).join("\n"),
        user: userPrompt,
        meta: {
            novelLength: normalizedNovel.length,
            novelPreview: normalizedNovel.slice(0, 200),
            truncatedLength: truncatedNovel.length,
            style,
            pageSize: resolvedPageSize
        }
    };
}
