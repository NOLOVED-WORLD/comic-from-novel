const serviceName = "comic-from-novel";

function requireEnv(key, hint) {
    const value = process.env[key];
    if (!value) {
        throw new Error(`Missing required environment variable ${key}${hint ? ` (${hint})` : ""}`);
    }
    return value;
}

export const env = {
    serviceName,
    logLevel: process.env.LOG_LEVEL || "info",
    deepseek: {
        baseURL: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
        apiKey: requireEnv("DEEPSEEK_API_KEY", "DeepSeek API key"),
        model: process.env.DEEPSEEK_MODEL || "deepseek-reasoner"
    },
    doubao: {
        baseURL: process.env.DOUBAO_BASE_URL || "https://ark.cn-beijing.volces.com/api/v3",
        apiKey: requireEnv("DOUBAO_API_KEY", "Doubao Seedream API key"),
        imageModel: process.env.DOUBAO_IMAGE_MODEL || "doubao-seedream-4-0-250828",
        defaultSize: (process.env.DOUBAO_IMAGE_SIZE || "2K").toUpperCase()
    }
};
