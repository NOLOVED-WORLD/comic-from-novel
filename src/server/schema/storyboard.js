import { z } from "zod";

export const RoleSchema = z.object({
    name: z.string(),
    description: z.string().optional(),
    visualCard: z.string() // 英文外观关键词
});


export const PanelSchema = z.object({
    id: z.string(),
    shot: z.enum(["CU","MCU","MS","FS","WS"]), // 近景到大全
    scene: z.string(),
    action: z.string(),
    dialogue: z.array(z.object({ who: z.string(), text: z.string() })).default([]),
});


export const StoryboardSchema = z.object({
    title: z.string(),
    style: z.enum(["manga-bw","manga-color","cartoon","watercolor"]).default("manga-bw"),
    roles: z.array(RoleSchema).min(1),
    layout: z.enum(["2x3","3x3"]).default("2x3"),
    panels: z.array(PanelSchema).min(4).max(12)
});