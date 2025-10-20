import {StoryboardSchema} from "@/server/storyboard/schema";
import {env} from "@/server/config/env";
import {createChildLogger} from "@/server/lib/logger";
import {resolveStoryboardProvider} from "@/server/llm/providers/storyboardProvider";
import {buildStoryboardPrompt} from "@/server/storyboard/prompt";

const log = createChildLogger({ module: "storyboard.service" });

function stripNullFields(value) {
    if (Array.isArray(value)) {
        return value.map(stripNullFields);
    }

    if (value && typeof value === "object") {
        const result = {};
        for (const [key, child] of Object.entries(value)) {
            if (child !== null) {
                result[key] = stripNullFields(child);
            }
        }
        return result;
    }

    return value;
}

export async function generateStoryboard(novel, style = "manga-bw", options = {}) {
    const {system, user, meta} = buildStoryboardPrompt(novel, style);
    const defaultTemperature = Number.isFinite(env.storyboard.temperature) ? env.storyboard.temperature : 0.4;
    const temperature = options.temperature ?? defaultTemperature;
    const {client, model, provider} = resolveStoryboardProvider(options);

    log.info({
        provider,
        model,
        style,
        temperature,
        novelLength: meta.novelLength,
        novelPreview: meta.novelPreview
    }, "Requesting storyboard from LLM provider");

    try {
        const response = await client.chat.completions.create({
            model,
            temperature,
            response_format: {type: "json_object"},
            messages: [{role: "system", content: system}, {role: "user", content: user}]
        });

        const message = response?.choices?.[0]?.message?.content || "{}";
        log.debug({
            finishReason: response?.choices?.[0]?.finish_reason,
            model: response?.model,
            usage: response?.usage,
            provider
        }, "Received storyboard metadata from provider");
        log.debug({ rawContent: message, provider }, "Storyboard raw content from provider");

        const json = stripNullFields(JSON.parse(message));
        const storyboard = StoryboardSchema.parse(json);
        log.info({ panelCount: storyboard.panels.length, provider, model }, "Storyboard parsed and validated");
        return storyboard;
    } catch (error) {
        log.error({ err: error, provider, model }, "Failed to generate storyboard");
        throw error;
    }
}

export const makeStoryboard = generateStoryboard;
