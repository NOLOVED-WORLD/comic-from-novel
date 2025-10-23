import {NextResponse} from "next/server";
import {randomUUID} from "node:crypto";
import {runPipeline} from "@/server/pipline/run";
import {createChildLogger} from "@/server/lib/logger";

const log = createChildLogger({ module: "api.run" });

export async function POST(req) {
    const requestId = randomUUID();
    const requestLog = log.child({ requestId });

    try {
        const body = await req.json();
        const excerpt = (body?.excerptText ?? body?.novel ?? "").trim();
        const sessionId = body?.sessionId ?? body?.session_id ?? undefined;
        const userInstructions = body?.userInstructions ?? body?.user_instructions ?? undefined;
        const memoryMetadata = body?.memoryMetadata ?? body?.memory_metadata ?? undefined;
        const memoryProviderOptions = body?.memoryProviderOptions ?? undefined;
        const storyboardOptions = body?.storyboardOptions ?? body?.storyboard_provider_options ?? undefined;
        const pageImageCountRaw = body?.pageImageCount ?? body?.panelImageCount;
        const pageImageCount = Number.isFinite(pageImageCountRaw) ? Number(pageImageCountRaw) : 1;
        const pageStyle = body?.pageStyle ?? body?.panelStyle ?? undefined;
        const rawPageSize = typeof body?.pageSize === "string"
            ? body.pageSize
            : (typeof body?.panelSize === "string" ? body.panelSize : undefined);
        const pageSize = rawPageSize ? rawPageSize.toString() : undefined;
        const sequentialPages = body?.sequentialPages === true;
        const parallelLimit = Number.isFinite(body?.parallelLimit) ? Number(body?.parallelLimit) : undefined;

        requestLog.info({
            excerptLength: excerpt.length,
            sessionId,
            pageImageCount,
            pageStyle,
            pageSize,
            sequentialPages
        }, "Received pipeline request");

        if (!excerpt) {
            requestLog.warn("Received empty excerpt payload");
            return NextResponse.json({ error: "excerptText is empty" }, { status: 400 });
        }

        const result = await runPipeline(excerpt, {
            sessionId,
            userInstructions,
            memoryMetadata,
            memoryProviderOptions,
            storyboardOptions,
            pageImageCount,
            pageStyle,
            pageSize,
            sequentialPages,
            parallelLimit
        });
        requestLog.info({
            sessionId: result.sessionId,
            pages: result.pages,
            panels: result.panels,
            durations: result.durations,
            artifactCount: result.pageArtifacts?.length ?? 0
        }, "Pipeline completed successfully");
        return NextResponse.json(result);
    } catch (e) {
        requestLog.error({ err: e }, "Pipeline failed");
        return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
    }
}

export const dynamic = "force-dynamic";
