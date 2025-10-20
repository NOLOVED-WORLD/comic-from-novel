import OpenAI from "openai";
import {env} from "@/server/config/env";
import {createChildLogger} from "@/server/lib/logger";

let client;
const log = createChildLogger({ module: "clients.openai" });

export function getOpenAIClient() {
    if (client) return client;

    if (!env.openai.apiKey) {
        throw new Error("Missing OPENAI_API_KEY for OpenAI provider");
    }

    log.debug({ baseURL: env.openai.baseURL }, "Initializing OpenAI client");
    client = new OpenAI({
        apiKey: env.openai.apiKey,
        baseURL: env.openai.baseURL
    });
    return client;
}
