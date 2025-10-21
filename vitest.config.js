import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const rootDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    test: {
        environment: "node",
        testTimeout: 1200_000,
        alias: {
            "@": resolve(rootDir, "src")
        },
        include: ["src/server/tests/**/*.test.js"]
    }
});
