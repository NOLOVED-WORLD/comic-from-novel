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
        const novel = (body?.novel || "").trim();
        const pageImageCount = 1;
        const pageStyle = body?.pageStyle ?? body?.panelStyle ?? undefined;
        const rawPageSize = typeof body?.pageSize === "string"
            ? body.pageSize
            : (typeof body?.panelSize === "string" ? body.panelSize : undefined);
        const pageSize = rawPageSize ? rawPageSize.toString() : undefined;
        const sequentialPages = body?.sequentialPages === true;
        requestLog.info({ novelLength: novel.length, pageImageCount, pageStyle, pageSize, sequentialPages }, "Received pipeline request");

        if (!novel) {
            requestLog.warn("Received empty novel payload");
            return NextResponse.json({ error: "novel is empty" }, { status: 400 });
        }

        const result = await runPipeline(novel, {
            pageImageCount,
            pageStyle,
            pageSize,
            sequentialPages
        });
        requestLog.info({
            pages: result.pages,
            panels: result.panels,
            durations: result.durations,
            storyboardPages: result.storyboard?.pages?.length ?? 0,
            artifactCount: result.pageArtifacts?.length ?? 0
        }, "Pipeline completed successfully");
        return NextResponse.json(result);
    } catch (e) {
        requestLog.error({ err: e }, "Pipeline failed");
        return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
    }
}

export const dynamic = "force-dynamic";
