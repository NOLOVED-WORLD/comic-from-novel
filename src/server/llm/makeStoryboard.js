import {StoryboardSchema} from "@/server/schema/storyboard";
import {env} from "@/server/config/env";
import {getDeepseekClient} from "@/server/llm/deepseek";
import {createChildLogger} from "@/server/lib/logger";

const log = createChildLogger({ module: "llm.makeStoryboard" });

export async function makeStoryboard(novel, style = "manga-bw") {
    const client = getDeepseekClient();
    const normalizedNovel = `${novel || ""}`;
    const sys = [
        "你是漫画分镜编剧。",
        "严格按照下面的 StoryboardSchema 只输出 JSON，不要解释，不要多余字段。",
        `StoryboardSchema = {
  "title": string,
  "style": "manga-bw" | "manga-color" | "cartoon" | "watercolor",
  "roles": [
    {"name": string, "description"?: string, "visualCard": string}
  ],
  "layout": "2x3" | "3x3",
  "panels": [
    {
      "id": string,
      "shot": "CU" | "MCU" | "MS" | "FS" | "WS",
      "scene": string,
      "action": string,
      "dialogue": [{"who": string, "text": string}]
    }
  ]
}`,
        "所有字符串必须是双引号，所有枚举值必须来自给定集合，dialogue 没有内容时返回空数组。"
    ].join("\n");

    const user = `
【小说】（截断到 10000 字符内）
${normalizedNovel.slice(0, 10000)}

【要求】
- 使用 "2x3" 网格，4~12 格，layout 字段固定为 "2x3"。
- 生成角色列表 roles（每个含 visualCard，英文外观关键词，如 "short black hair, hoodie"）
- 每格包含 id/shot/scene/action/dialogue（对白列表，尽量简短），id 使用 "panel-1" 这类字符串。
- style=${style}
- 严禁输出图片中文字；文字由前端气泡叠加。
- 输出 JSON：{title, style, roles, layout, panels}
`;

    log.info({
        style,
        novelLength: normalizedNovel.length,
        novelPreview: normalizedNovel.slice(0, 200)
    }, "Requesting storyboard from DeepSeek");

    try {
        const response = await client.chat.completions.create({
            model: env.deepseek.model,
            temperature: 0.4,
            response_format: {type: "json_object"},
            messages: [{role: "system", content: sys}, {role: "user", content: user}]
        });

        const message = response?.choices?.[0]?.message?.content || "{}";
        log.debug({
            finishReason: response?.choices?.[0]?.finish_reason,
            model: response?.model,
            usage: response?.usage
        }, "Received storyboard metadata from DeepSeek");
        log.debug({ rawContent: message }, "DeepSeek storyboard raw content");

        const json = JSON.parse(message);
        const storyboard = StoryboardSchema.parse(json);
        log.info({ panelCount: storyboard.panels.length }, "Storyboard parsed and validated");
        return storyboard;
    } catch (error) {
        log.error({ err: error }, "Failed to generate storyboard");
        throw error;
    }
}
