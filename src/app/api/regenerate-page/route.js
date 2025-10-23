import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import { createChildLogger } from "@/server/lib/logger";
import { regeneratePageImage, RegeneratePageRequestSchema } from "@/server/pipline/regeneratePage";

const log = createChildLogger({ module: "api.regeneratePage" });

export async function POST(req) {
    const requestId = randomUUID();
    const requestLog = log.child({ requestId });
    try {
        const body = await req.json();
        const parsed = RegeneratePageRequestSchema.parse(body);
        requestLog.info({
            sessionId: parsed.sessionId,
            runId: parsed.runId,
            pageIndex: parsed.pageIndex,
            pageImageCount: parsed.pageImageCount,
            contextImages: parsed.contextImages?.length ?? 0
        }, "Received regenerate page request");

        const result = await regeneratePageImage(parsed, { skipValidation: true });

        requestLog.info({
            pageIndex: result.pageIndex,
            durationMs: result.durations.imageMs
        }, "Regenerated page successfully");
        return NextResponse.json(result);
    } catch (err) {
        if (err instanceof ZodError) {
            requestLog.warn({ issues: err.issues }, "Regenerate page request validation failed");
            return NextResponse.json({ error: err.flatten() }, { status: 400 });
        }
        requestLog.error({ err }, "Regenerate page request failed");
        return NextResponse.json({ error: String(err?.message || err) }, { status: 500 });
    }
}

export const dynamic = "force-dynamic";
