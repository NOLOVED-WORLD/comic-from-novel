import { z } from "zod";

const DialogueSchema = z.object({
    who: z.string(),
    text: z.string()
});

const RoleRelationshipSchema = z.object({
    target: z.string(),
    dynamic: z.string()
});

export const RoleSchema = z.object({
    name: z.string(),
    role: z.string(), // 角色在故事中的定位，如主角、反派等
    appearance: z.object({
        physique: z.string(), // 身材与体态
        features: z.string(), // 面部或显著特征
        attire: z.string(), // 服饰与配件
        palette: z.string() // 颜色与整体视觉风格
    }),
    personality: z.object({
        traits: z.array(z.string()).min(3), // 性格关键词
        motivations: z.string(), // 核心动力与欲望
        conflict: z.string(), // 内心或外部冲突
        voice: z.string() // 说话方式或语气特征
    }),
    goal: z.string(), // 近期目标或任务
    backstory: z.string(), // 背景故事
    relationships: z.array(RoleRelationshipSchema).default([]), // 与其他角色关系
    notableItems: z.string().optional(), // 关键道具或标志物
    visualCard: z.string() // 英文关键词串，用于图像提示
});

const PanelCharacterSchema = z.object({
    name: z.string(),
    pose: z.string(), // 姿态与动作
    expression: z.string(), // 表情
    interaction: z.string(), // 与他人或环境互动
    focus: z.string().optional() // 镜头关注点或心理状态
});

const PanelTransitionSchema = z.object({
    fromPrevious: z.string(),
    toNext: z.string()
});

export const PanelSchema = z.object({
    id: z.string(),
    beatId: z.string(), // 对应该分镜所属的节奏/页面
    shot: z.enum(["ECU","CU","MCU","MS","FS","WS","OTS","BirdsEye","LowAngle","DutchAngle"]),
    focus: z.string(), // 镜头重点
    setting: z.object({
        time: z.string(), // 时间、时段
        location: z.string(), // 具体地点
        environment: z.string(), // 环境元素、氛围
        lighting: z.string(), // 光线与色调
        weather: z.string().optional(),
        props: z.string().optional() // 关键道具摆放
    }),
    camera: z.object({
        angle: z.string(), // 摄影机角度
        movement: z.string(), // 摄影机运动
        framing: z.string() // 构图或取景说明
    }),
    action: z.string(), // 主要事件/动作描写
    characters: z.array(PanelCharacterSchema).min(1),
    dialogue: z.array(DialogueSchema).default([]),
    narration: z.string().optional(), // 旁白或内心戏
    transition: PanelTransitionSchema // 与前后画面的衔接
});

const PageContinuitySchema = z.object({
    fromPrevious: z.string(),
    toNext: z.string()
});

export const PageSchema = z.object({
    id: z.string(),
    beatId: z.string(),
    title: z.string(),
    summary: z.string(), // 页面要点与节奏
    timeline: z.string(), // 长图从上到下的时间线描述
    layout: z.string(), // 分镜在长图中的排布说明
    mood: z.string(), // 页面整体氛围
    continuity: PageContinuitySchema, // 与前后长图的衔接
    size: z.literal("1080x5400").default("1080x5400"),
    panels: z.array(PanelSchema).min(1).max(6)
});

export const NarrativeBeatSchema = z.object({
    id: z.string(),
    title: z.string(),
    summary: z.string(),
    conflict: z.string(),
    outcome: z.string(),
    pageIds: z.array(z.string()).min(1) // 涉及的长图 ID
});

export const StoryboardSchema = z.object({
    title: z.string(),
    logline: z.string(),
    premise: z.string(),
    tone: z.string(),
    themes: z.array(z.string()).min(2),
    style: z.enum(["manga-bw","manga-color","cartoon","watercolor"]).default("manga-bw"),
    roles: z.array(RoleSchema).min(1),
    narrativeOutline: z.array(NarrativeBeatSchema).min(2),
    layout: z.literal("vertical-scroll").default("vertical-scroll"),
    pageSize: z.literal("1080x5400").default("1080x5400"),
    pages: z.array(PageSchema).min(1).max(10)
});
