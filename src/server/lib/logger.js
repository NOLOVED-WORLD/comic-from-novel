import pino from "pino";
import {env} from "@/server/config/env";

export const logger = pino({
    level: env.logLevel,
    base: { service: env.serviceName }
});

export function createChildLogger(bindings) {
    return logger.child(bindings);
}
