import OpenAI from "openai";
import {env} from "@/server/config/env";
import {createChildLogger} from "@/server/lib/logger";

let client;
const log = createChildLogger({ module: "clients.deepseek" });

export function getDeepseekClient() {
    if (client) return client;

    log.debug({ baseURL: env.deepseek.baseURL, model: env.deepseek.model }, "Initializing DeepSeek client");
    client = new OpenAI({
        apiKey: env.deepseek.apiKey,
        baseURL: env.deepseek.baseURL
    });
    return client;
}
