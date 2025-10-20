import fs from "node:fs/promises";
import path from "node:path";
import pLimit from "p-limit";
import {makeStoryboard} from "@/server/storyboard/service";
import {generateImages} from "../image/doubao";
import {createChildLogger} from "@/server/lib/logger";
import {env} from "@/server/config/env";

const log = createChildLogger({ module: "pipeline.run" });

function makeImagePrompts(sb) {
    const stylePreset = sb.style === "manga-bw"
        ? "manga, black and white, screentone, clean lineart, no text"
        : "cartoon, clean outlines, no text";

    const cast = sb.roles.map(r => r.visualCard).join("; ");


    return sb.panels.map((p, idx) => ({
        idx,
        prompt: [
            stylePreset,
            `Setting: ${[
                p.setting.location,
                p.setting.time,
                p.setting.environment,
                p.setting.lighting,
                p.setting.weather,
                p.setting.props
            ].filter(Boolean).join(", ")}`,
            `Focus: ${p.focus}`,
            `Action: ${p.action}`,
            `Characters: ${p.characters.map(c => {
                const focus = c.focus ? `, focus ${c.focus}` : "";
                return `${c.name}: ${c.pose}, ${c.expression}, interaction ${c.interaction}${focus}`;
            }).join(" | ")}`,
            `Camera: ${p.shot} shot, angle ${p.camera.angle}, framing ${p.camera.framing}, movement ${p.camera.movement}`,
            `Global cast keywords: ${cast}`,
            p.narration ? `Narration tone: ${p.narration}` : null,
            sb.logline ? `Story hook: ${sb.logline}` : null
        ].filter(Boolean).join(". ") + "."
    }));
}


export async function runPipeline(novelText, options = {}) {

    const {
        panelStyle = "manga-bw",
        panelImageCount = 1,
        panelSize = env.doubao.defaultSize
    } = options;

    const runId = Date.now();
    const startedAt = Date.now();
    const runLog = log.child({ runId });

    runLog.info({ novelPreview: `${(novelText || "").slice(0, 200)}` }, "Starting comic pipeline");

    const storyboard = await makeStoryboard(novelText, panelStyle);
    runLog.info({
        title: storyboard.title,
        panelCount: storyboard.panels.length,
        panelStyle,
        panelImageCount,
        panelSize,
        roles: storyboard.roles.map(r => r.name)
    }, "Storyboard created");

    const prompts = makeImagePrompts(storyboard);
    runLog.debug({ prompts }, "Image prompts prepared");

    const outDir = path.join(process.cwd(), "public", "comics", `run-${runId}`);
    await fs.mkdir(outDir, { recursive: true });
    runLog.info({ outDir: path.relative(process.cwd(), outDir) }, "Output directory ready");

    const panelOutputs = [];
    const limit = pLimit(3);
    await Promise.all(prompts.map(p =>
        limit(async () => {
            const panelLog = runLog.child({ panelIndex: p.idx + 1 });
            const promptPreview = p.prompt.length > 500 ? `${p.prompt.slice(0, 500)}…` : p.prompt;
            panelLog.info({ promptPreview }, "Generating panel image");

            const images = await generateImages({
                prompt: p.prompt,
                size: panelSize,
                maxImages: panelImageCount
            });

            const panelResult = {
                panelIndex: p.idx + 1,
                files: [],
                urls: []
            };

            await Promise.all(images.map(async (image, variantIdx) => {
                const variantSuffix = panelImageCount > 1 ? `_v${variantIdx + 1}` : "";
                const fileName = `panel_${p.idx + 1}${variantSuffix}.png`;
                const filePath = path.join(outDir, fileName);
                const webPath = path.posix.join("/comics", `run-${runId}`, fileName);

                if (image?.buffer) {
                    await fs.writeFile(filePath, image.buffer);
                    panelResult.files.push({
                        path: webPath,
                        bytes: image.buffer.length,
                        meta: image.meta
                    });
                    panelLog.info({
                        savedAs: webPath,
                        bytes: image.buffer.length,
                        variant: variantIdx + 1,
                        meta: image.meta
                    }, "Panel image variant saved");
                    return;
                }

                if (image?.url) {
                    panelResult.urls.push({
                        url: image.url,
                        meta: image.meta
                    });
                    panelLog.info({
                        variant: variantIdx + 1,
                        url: image.url,
                        meta: image.meta
                    }, "Panel image variant available via URL");
                    return;
                }

                panelLog.warn({ variant: variantIdx + 1 }, "Doubao returned variant without buffer or URL");
            }));

            if (panelResult.files.length === 0 && panelResult.urls.length === 0) {
                const error = new Error("Doubao did not return usable image data for panel");
                panelLog.error({ images }, "Panel image generation yielded no artifacts");
                throw error;
            }

            panelOutputs.push(panelResult);
        })
    ));

    const storyboardPath = path.join(outDir, "storyboard.json");
    await fs.writeFile(storyboardPath, JSON.stringify(storyboard, null, 2));
    runLog.info({ storyboardPath: path.posix.join("/comics", `run-${runId}`, "storyboard.json") }, "Storyboard JSON saved");

    const durationMs = Date.now() - startedAt;
    panelOutputs.sort((a, b) => a.panelIndex - b.panelIndex);
    runLog.info({ durationMs, panelImageCount, panelSize }, "Comic pipeline finished");

    return {
        outDir: `/comics/run-${runId}`,
        panels: storyboard.panels.length,
        panelImageCount,
        panelSize,
        panelArtifacts: panelOutputs
    };



}
