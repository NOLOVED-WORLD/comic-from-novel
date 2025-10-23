/**
 * 将分镜结构转化为绘图提示计划，保证每页包含统一风格与剧情承接信息。
 * @param {import("@/server/storyboard/schema").StoryboardSchema} storyboard 验证后的分镜数据。
 * @param {{stylePrompt: string, pageSize: string, memorySummary?: object}} options 风格关键字与目标尺寸。
 * @returns {Array<{idx:number,page:any,basePrompt:string,continuityNote:string}>} 绘图计划，供后续生成使用。
 */
export function buildPagePlans(storyboard, { stylePrompt, pageSize, memorySummary }) {
    const memoryRoles = new Map(
        (memorySummary?.roles || []).map(role => [role.name, role])
    );
    const worldHighlights = (memorySummary?.world || [])
        .map(item => `${item.name}：${item.description}`)
        .join(" / ");
    const styleHighlights = (memorySummary?.style || [])
        .map(item => `${item.label}=>${item.description}`)
        .join(" / ");

    const globalStoryNotes = [
        storyboard.logline ? `Logline: ${storyboard.logline}` : null,
        storyboard.premise ? `Premise: ${storyboard.premise}` : null,
        `Tone: ${storyboard.tone}`,
        `Themes: ${storyboard.themes.join("、")}`
    ].filter(Boolean).join(" / ");

    const roleDirectives = storyboard.roles.map(role => {
        const { appearance, personality } = role;
        const memoryRole = memoryRoles.get(role.name);
        const visualAnchor = memoryRole?.visualCard || role.visualCard;
        const appearanceOverride = memoryRole?.appearance || {};
        return [
            `${role.name}: ${visualAnchor}`,
            `physique ${appearanceOverride.physique || appearance.physique}`,
            `features ${appearanceOverride.features || appearance.features}`,
            `attire ${appearanceOverride.attire || appearance.attire}`,
            `palette ${appearanceOverride.palette || appearance.palette}`,
            `traits ${personality.traits.join("/")}`,
            `voice ${personality.voice}`
        ].join("; ");
    }).join(" | ");

    const beatMap = new Map(storyboard.narrativeOutline.map(beat => [beat.id, beat]));

    return storyboard.pages.map((page, idx) => {
        const beat = beatMap.get(page.beatId);
        const panelDetails = page.panels.map((panel, panelIdx) => {
            const settingPieces = [
                panel.setting.time,
                panel.setting.location,
                panel.setting.environment,
                panel.setting.lighting,
                panel.setting.weather,
                panel.setting.props
            ].filter(Boolean).join("；");

            const characters = panel.characters.map(character => {
                const focus = character.focus ? `，镜头关注 ${character.focus}` : "";
                return `${character.name}：姿态 ${character.pose}，表情 ${character.expression}，互动 ${character.interaction}${focus}`;
            }).join(" | ");

            const dialogue = (panel.dialogue || []).length
                ? `对白：${panel.dialogue.map(line => `${line.who}：「${line.text}」`).join("；")}`
                : "对白：无";

            const narration = panel.narration ? `旁白：${panel.narration}` : "";

            return [
                `Panel ${panelIdx + 1} (${panel.id})`,
                `镜头 ${panel.shot}`,
                `焦点 ${panel.focus}`,
                `场景 ${settingPieces}`,
                `动作 ${panel.action}`,
                `人物 ${characters}`,
                `摄影 ${panel.camera.angle} 角度，运动 ${panel.camera.movement}，取景 ${panel.camera.framing}`,
                dialogue,
                narration
            ].filter(Boolean).join("；");
        }).join(" ");

        const beatContext = beat
            ? `对应节奏 ${beat.title}：概要 ${beat.summary}；冲突 ${beat.conflict}；结果 ${beat.outcome}`
            : "";

        const continuity = `承接：${page.continuity.fromPrevious}；延伸：${page.continuity.toNext}`;

        const baseParts = [
            stylePrompt,
            `Page size ${pageSize}, top-to-bottom reading order, cinematic pacing, multiple panels within one vertical long strip, avoid speech bubbles.`,
            globalStoryNotes,
            `角色一致性：${roleDirectives}`,
            `页面标题 ${page.title}，摘要 ${page.summary}`,
            `时间线：${page.timeline}`,
            `排布：${page.layout}`,
            `氛围：${page.mood}`,
            worldHighlights ? `世界观：${worldHighlights}` : null,
            styleHighlights ? `风格锚点：${styleHighlights}` : null,
            continuity,
            beatContext,
            `分镜拆解：${panelDetails}`
        ].filter(Boolean);

        return {
            idx,
            page,
            basePrompt: baseParts.join(" "),
            continuityNote: `${page.title}：${page.summary}（${page.mood}）`
        };
    });
}
