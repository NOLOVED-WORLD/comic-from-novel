import { env } from "@/server/config/env";
import { createChildLogger } from "@/server/lib/logger";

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
        url: img.url ?? null,
        meta: img.meta
    }));
}

export async function generateImages({
    prompt,
    size = env.doubao.defaultSize,
    responseFormat = "url",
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
        watermark:false,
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
        let parsedError;
        try {
            parsedError = JSON.parse(errorText);
        } catch {
            parsedError = null;
        }

        if (parsedError?.error?.code === "OutputImageSensitiveContentDetected") {
            const sensitiveError = new Error(parsedError.error?.message || "Doubao blocked image output due to sensitive content");
            sensitiveError.code = "DOUBAO_SENSITIVE_OUTPUT";
            log.warn({
                status: response.status,
                statusText: response.statusText,
                doubaoError: parsedError.error
            }, "Doubao blocked image for sensitive content; skipping");
            throw sensitiveError;
        }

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

    const images = (payload?.data || []).map((item, index) => ({
        index,
        url: item?.url ?? null,
        meta: {
            id: item?.id ?? item?.image_id ?? null,
            seed: item?.seed ?? null,
            size: item?.size ?? null
        }
    }));

    const validImages = images.filter(image => typeof image.url === "string" && image.url.length > 0);
    if (validImages.length === 0) {
        const error = new Error("Doubao image generation returned no usable URLs");
        log.error({ payload }, "Doubao response missing URL outputs");
        throw error;
    }

    log.debug({
        usage: payload?.usage ?? null,
        images: summariseImages(validImages)
    }, "Doubao images generated successfully");

    return validImages;
}
