const STYLE_PRESETS = {
    "manga-bw": "Vertical manga page, black and white, screentone, cinematic lighting, no text overlays",
    "manga-color": "Vertical manga page, full color, vibrant gradients, stylized screentone accents, cinematic lighting, no text overlays",
    cartoon: "Vertical comic strip, cel shading, bold outlines, saturated palette, dynamic poses, no text overlays",
    watercolor: "Vertical illustrated page, watercolor textures, soft edges, storybook aesthetic, atmospheric lighting, no text overlays"
};

const FALLBACK_STYLE = STYLE_PRESETS["manga-bw"];

/**
 * 将前端选择的分镜风格映射为稳定的提示词片段。
 * @param {string} style 枚举值，来自 StoryboardSchema.style。
 * @returns {string} 绘图提示中的风格描述。
 */
export function resolveStylePrompt(style) {
    return STYLE_PRESETS[style] ?? FALLBACK_STYLE;
}

export const availableStoryboardStyles = Object.freeze(Object.keys(STYLE_PRESETS));
