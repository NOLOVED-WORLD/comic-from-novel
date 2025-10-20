const NOVEL_MAX_CHARS = 10_000;

const systemPromptLines = [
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
  "layout": "2x3" | "3x3",
  "panels": Panel[]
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
  "panels": string[]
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
    "themes 至少 2 个关键词；personality.traits 至少 3 个关键词；visualCard 使用 6~12 个英文关键词用逗号分隔。",
    "setting.* 与 action 必须使用至少两句中文具体描述环境氛围和人物动作；transition 描述与前后分镜的衔接方式。",
    "所有字符串使用双引号，枚举值必须来自给定集合；无对白时 dialogue 输出空数组。"
];

export function buildStoryboardPrompt(novel, style = "manga-bw") {
    const normalizedNovel = `${novel || ""}`;
    const truncatedNovel = normalizedNovel.slice(0, NOVEL_MAX_CHARS);

    const userPrompt = `
【小说】（截断到 ${NOVEL_MAX_CHARS} 字符内）
${truncatedNovel}

【要求】
- 输出 title/logline/premise/tone/themes，总结故事核心、氛围与主题关键词（themes 取 2~4 个中文词）。
- layout 固定为 "2x3"，总格数保持 4~12。
- 生成 roles：name 使用便于识别的名字，role 描述故事职能；appearance 字段需细化体态、五官特征、服装道具、色彩；personality 的 traits 提供 3~5 个中文或英文关键词，motivation/conflict/voice 用完整句；goal 和 backstory 至少两句；relationships 如无可以输出 []；visualCard 用 6~12 个英文关键词概括外形与服饰。
- 创建 narrativeOutline：3~6 个节奏段，按剧情发展依次列出，summary/conflict/outcome 各用至少两句中文，panels 列出关联的分镜 id。
- panels: id 使用 "panel-1" 形式；beatId 必须引用 narrativeOutline 的 id；focus 描述镜头主要关注点；setting/time/location/environment/lighting/weather/props 以具体细节写成两句以上中文；camera 描写镜头角度、运动、构图；action 用两句以上中文说明人物行为与情绪转折，衔接前后镜头；characters 阵列列出所有出镜角色及姿态、表情、互动；transition 描述上一格与下一格的过渡（第一格 fromPrevious 可写 "开场" 之类，最后一格 toNext 可写 "结束"）；dialogue 列表中的对白紧扣剧情，无对白则 []；narration 可用于内心或旁白。
- style=${style}
- 严禁输出图片中文字；文字由前端气泡叠加。
- 输出 JSON：{title, logline, premise, tone, themes, style, roles, narrativeOutline, layout, panels}
`;

    return {
        system: systemPromptLines.join("\n"),
        user: userPrompt,
        meta: {
            novelLength: normalizedNovel.length,
            novelPreview: normalizedNovel.slice(0, 200),
            truncatedLength: truncatedNovel.length,
            style
        }
    };
}
