import OpenAI from "openai";
import {env} from "@/server/config/env";
import {createChildLogger} from "@/server/lib/logger";

let client;
const log = createChildLogger({ module: "clients.deepseek" });

export function getDeepseekClient() {
    if (client) return client;

    if (!env.deepseek.apiKey) {
        throw new Error("Missing DEEPSEEK_API_KEY for DeepSeek provider");
    }

    log.debug({ baseURL: env.deepseek.baseURL, model: env.deepseek.model }, "Initializing DeepSeek client");
    client = new OpenAI({
        apiKey: env.deepseek.apiKey,
        baseURL: env.deepseek.baseURL
    });
    return client;
}
