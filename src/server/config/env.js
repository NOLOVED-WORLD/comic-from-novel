const serviceName = "comic-from-novel";

function requireEnv(key, hint) {
    const value = process.env[key];
    if (!value) {
        throw new Error(`Missing required environment variable ${key}${hint ? ` (${hint})` : ""}`);
    }
    return value;
}

function optionalEnv(key) {
    return process.env[key];
}

export const env = {
    serviceName,
    logLevel: process.env.LOG_LEVEL || "info",
    storyboard: {
        provider: process.env.STORYBOARD_LLM_PROVIDER || "deepseek",
        model: process.env.STORYBOARD_LLM_MODEL || undefined,
        temperature: (() => {
            const raw = process.env.STORYBOARD_LLM_TEMPERATURE;
            if (!raw) return undefined;
            const parsed = Number.parseFloat(raw);
            return Number.isNaN(parsed) ? undefined : parsed;
        })()
    },
    memory: {
        provider: process.env.MEMORY_LLM_PROVIDER
            || process.env.STORYBOARD_LLM_PROVIDER
            || "deepseek",
        model: process.env.MEMORY_LLM_MODEL || undefined,
        temperature: (() => {
            const raw = process.env.MEMORY_LLM_TEMPERATURE;
            if (!raw) return undefined;
            const parsed = Number.parseFloat(raw);
            return Number.isNaN(parsed) ? undefined : parsed;
        })()
    },
    deepseek: {
        baseURL: optionalEnv("DEEPSEEK_BASE_URL") || "https://api.deepseek.com",
        apiKey: optionalEnv("DEEPSEEK_API_KEY"),
        model: optionalEnv("DEEPSEEK_MODEL") || "deepseek-reasoner"
    },
    openai: {
        baseURL: optionalEnv("OPENAI_BASE_URL") || undefined,
        apiKey: optionalEnv("OPENAI_API_KEY"),
        model: optionalEnv("OPENAI_MODEL") || "gpt-4o-mini"
    },
    doubao: {
        baseURL: process.env.DOUBAO_BASE_URL || "https://ark.cn-beijing.volces.com/api/v3",
        apiKey: requireEnv("DOUBAO_API_KEY", "Doubao Seedream API key"),
        imageModel: process.env.DOUBAO_IMAGE_MODEL || "doubao-seedream-4-0-250828",
        defaultSize: (process.env.DOUBAO_IMAGE_SIZE || "1080x5400").toUpperCase()
    }
};
