import { createHash } from "node:crypto";
import { toSlug } from "@/server/pipline/utils";

/**
 * 统一根据 sessionId 推导 slug，保证非 ASCII 情况下仍能保持一致。
 */
export function resolveSessionSlug(sessionId) {
    const safeId = `${sessionId || ""}`.trim();
    const fallbackSeed = safeId.length > 0 ? safeId : Date.now().toString(36);
    const fallback = `session-${createHash("sha1").update(fallbackSeed).digest("hex").slice(0, 8)}`;
    return toSlug(safeId, fallback);
}

