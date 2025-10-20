import {env} from "@/server/config/env";
import {createChildLogger} from "@/server/lib/logger";

const log = createChildLogger({ module: "image.doubao" });
const GENERATE_PATH = "/images/generations";

function buildSequentialPayload(maxImages, sequential) {
    const wantsMultiple = typeof maxImages === "number" && maxImages > 1;
    if (!wantsMultiple && !sequential) return null;

    const { mode = "auto", options = {} } = sequential || {};
    return {
        sequential_image_generation: mode,
        sequential_image_generation_options: {
            max_images: wantsMultiple ? maxImages : options?.max_images,
            ...options
        }
    };
}

function summariseImages(images) {
    return images.map((img, idx) => ({
        idx,
        hasBuffer: Boolean(img.buffer),
        url: img.url ?? null,
        meta: img.meta
    }));
}

export async function generateImages({
    prompt,
    size = env.doubao.defaultSize,
    responseFormat = "b64_json",
    references = [],
    maxImages = 1,
    sequential = null,
    stream = false,
    userOptions = {}
}) {
    if (!prompt) throw new Error("Missing prompt for image generation");
    if (stream) throw new Error("Doubao streaming responses are not yet supported");

    const promptPreview = prompt.length > 6000 ? `${prompt.slice(0, 6000)}…` : prompt;
    const normalisedSize = (() => {
        if (typeof size !== "string") return env.doubao.defaultSize;
        const trimmed = size.trim();
        if (/^\d+\s*[xX]\s*\d+$/.test(trimmed)) {
            const [w, h] = trimmed.split(/[xX]/).map(part => part.trim());
            return `${w}x${h}`;
        }
        return trimmed.toUpperCase();
    })();

    log.info({
        size: normalisedSize,
        promptPreview,
        maxImages,
        responseFormat,
        hasReferences: references.length > 0
    }, "Requesting images from Doubao");

    const body = {
        model: env.doubao.imageModel,
        prompt,
        size: normalisedSize,
        response_format: responseFormat,
        stream,
        ...userOptions
    };

    if (references.length) {
        body.image = references;
    }

    const sequentialPayload = buildSequentialPayload(maxImages, sequential);
    if (sequentialPayload) {
        Object.assign(body, sequentialPayload);
    }

    const response = await fetch(`${env.doubao.baseURL}${GENERATE_PATH}`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${env.doubao.apiKey}`
        },
        body: JSON.stringify(body)
    });

    if (!response.ok) {
        const errorText = await response.text().catch(() => "<failed to read body>");
        const error = new Error(`Doubao image generation failed with status ${response.status}`);
        log.error({
            status: response.status,
            statusText: response.statusText,
            body: errorText
        }, "Doubao image generation HTTP error");
        throw error;
    }

    let payload;
    try {
        payload = await response.json();
    } catch (err) {
        log.error({ err }, "Failed to parse Doubao JSON response");
        throw err;
    }

    if (payload?.error) {
        const apiError = new Error(`Doubao API error: ${payload.error?.message || payload.error}`);
        log.error({ apiError: payload.error }, "Doubao responded with error");
        throw apiError;
    }

    const images = (payload?.data || []).map((item, index) => {
        const base = {
            index,
            url: item?.url ?? null,
            meta: {
                id: item?.id ?? item?.image_id ?? null,
                seed: item?.seed ?? null
            }
        };

        if (item?.b64_json) {
            return {
                ...base,
                buffer: Buffer.from(item.b64_json, "base64")
            };
        }

        return {
            ...base,
            buffer: null
        };
    });

    if (images.length === 0) {
        const error = new Error("Doubao image generation returned no results");
        log.error({ payload }, "Doubao response missing image array");
        throw error;
    }

    log.info({ images: summariseImages(images) }, "Doubao images generated successfully");
    return images;
}
