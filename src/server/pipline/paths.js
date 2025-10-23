import path from "node:path";
import { resolveSessionSlug } from "@/server/session/slug";

/**
 * 统一生成会话目录与 URL：
 * - 物理路径：public/comics/<sessionSlug>
 * - 公网路径：/comics/<sessionSlug>
 */
export function createSessionPaths(sessionId) {
    const slug = resolveSessionSlug(sessionId);
    const baseDir = path.join(process.cwd(), "public", "comics", slug);
    const baseUrl = path.posix.join("/comics", slug);
    return {
        sessionSlug: slug,
        dir: baseDir,
        url: baseUrl
    };
}
