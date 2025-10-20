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
        const parsedCount = Number.parseInt(body?.panelImageCount, 10);
        const panelImageCount = Number.isNaN(parsedCount)
            ? 1
            : Math.min(Math.max(parsedCount, 1), 6);
        const panelStyle = body?.panelStyle || undefined;
        const panelSizeInput = typeof body?.panelSize === "string" ? body.panelSize.toUpperCase() : undefined;
        const allowedSizes = new Set(["2K", "4K"]);
        const panelSize = panelSizeInput && allowedSizes.has(panelSizeInput)
            ? panelSizeInput
            : undefined;
        requestLog.info({ novelLength: novel.length, panelImageCount, panelStyle, panelSize }, "Received pipeline request");

        if (!novel) {
            requestLog.warn("Received empty novel payload");
            return NextResponse.json({ error: "novel is empty" }, { status: 400 });
        }

        const result = await runPipeline(novel, {
            panelImageCount,
            panelStyle,
            panelSize
        });
        requestLog.info(result, "Pipeline completed successfully");
        return NextResponse.json(result);
    } catch (e) {
        requestLog.error({ err: e }, "Pipeline failed");
        return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
    }
}

export const dynamic = "force-dynamic";
