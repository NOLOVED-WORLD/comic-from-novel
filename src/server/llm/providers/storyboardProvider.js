import {env} from "@/server/config/env";
import {getDeepseekClient} from "@/server/llm/clients/deepseek";
import {getOpenAIClient} from "@/server/llm/clients/openai";

const providers = {
    deepseek: {
        getClient: () => getDeepseekClient(),
        getDefaultModel: () => env.deepseek.model
    },
    openai: {
        getClient: () => getOpenAIClient(),
        getDefaultModel: () => env.openai.model
    }
};

export function resolveStoryboardProvider(options = {}) {
    const requestedProvider = (options.provider || env.storyboard.provider || "deepseek").toLowerCase();
    const provider = providers[requestedProvider];

    if (!provider) {
        throw new Error(`Unsupported storyboard provider: ${requestedProvider}`);
    }

    const client = options.client
        || (typeof options.clientFactory === "function" ? options.clientFactory() : provider.getClient());
    const model = options.model || env.storyboard.model || provider.getDefaultModel?.();

    if (!model) {
        throw new Error(`Missing model configuration for storyboard provider: ${requestedProvider}`);
    }

    return {
        client,
        model,
        provider: requestedProvider
    };
}
