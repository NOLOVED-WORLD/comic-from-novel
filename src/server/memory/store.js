import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { MemoryExtractionResultSchema, MemoryNoteSchema, MemorySessionSchema, MemorySnapshotSchema, MemorySnapshotSummarySchema } from "@/server/memory/schema";
import { createChildLogger } from "@/server/lib/logger";
import { createSessionPaths } from "@/server/pipline/paths";

const memoryLog = createChildLogger({ module: "memory.store" });

/**
 * 校验 sessionId 合法性，确保不会写入非法路径。
 */
function ensureSafeSessionId(sessionId) {
    if (!sessionId || typeof sessionId !== "string") {
        throw new Error("sessionId 不能为空");
    }
    return sessionId.trim();
}

/**
 * 会话根目录：public/comics/<sessionSlug>
 */
function getSessionRootDir(sessionId) {
    const { sessionSlug, dir } = createSessionPaths(sessionId);
    return { slug: sessionSlug, dir };
}

/**
 * 记忆文件所在目录：public/comics/<sessionSlug>/memory
 */
function getSessionMemoryDir(sessionId) {
    const { dir } = getSessionRootDir(sessionId);
    return path.join(dir, "memory");
}

/**
 * 会话记忆 JSON 文件路径。
 */
function getSessionFilePath(sessionId) {
    return path.join(getSessionMemoryDir(sessionId), "session.json");
}

async function ensureSessionDirs(sessionId) {
    const memoryDir = getSessionMemoryDir(sessionId);
    await fs.mkdir(memoryDir, { recursive: true });
    return memoryDir;
}

async function loadSession(sessionId) {
    const filePath = getSessionFilePath(sessionId);
    try {
        await ensureSessionDirs(sessionId);
        const raw = await fs.readFile(filePath, "utf8");
        const parsed = JSON.parse(raw);
        return MemorySessionSchema.parse(parsed);
    } catch (err) {
        if (err.code === "ENOENT") {
            const now = Date.now();
            const emptySession = {
                sessionId: ensureSafeSessionId(sessionId),
                notes: [],
                snapshots: [],
                metadata: {
                    createdAt: now,
                    updatedAt: now
                }
            };
            await persistSession(emptySession);
            return MemorySessionSchema.parse(emptySession);
        }
        memoryLog.error({ err, sessionId }, "读取记忆会话失败");
        throw err;
    }
}

async function persistSession(session) {
    const parsed = MemorySessionSchema.parse(session);
    await ensureSessionDirs(parsed.sessionId);
    const filePath = getSessionFilePath(parsed.sessionId);
    const raw = JSON.stringify(parsed, null, 2);
    await fs.writeFile(filePath, raw, "utf8");
    return parsed;
}

/**
 * 标签统一小写且去除空白，方便后续搜索。
 */
function normaliseTags(tags) {
    if (!Array.isArray(tags)) return [];
    return tags
        .map(tag => `${tag || ""}`.trim())
        .filter(Boolean)
        .map(tag => tag.toLowerCase());
}

/**
 * 对笔记 payload 做深度合并，尽量保留新增信息并去除重复。
 */
function mergeNotePayload(existingPayload = {}, candidatePayload = {}) {
    const merged = { ...existingPayload };
    for (const [key, value] of Object.entries(candidatePayload)) {
        if (value === undefined || value === null) continue;
        const existingValue = merged[key];
        if (!existingValue || (typeof existingValue === "string" && existingValue.trim().length === 0)) {
            merged[key] = value;
            continue;
        }
        if (typeof existingValue === "string" && typeof value === "string") {
            if (existingValue.includes(value) || value.includes(existingValue)) {
                merged[key] = existingValue.length >= value.length ? existingValue : value;
            } else {
                merged[key] = `${existingValue}; ${value}`;
            }
            continue;
        }
        if (Array.isArray(existingValue) && Array.isArray(value)) {
            const seen = new Set(existingValue.map(item => JSON.stringify(item)));
            for (const item of value) {
                const serialised = JSON.stringify(item);
                if (!seen.has(serialised)) {
                    existingValue.push(item);
                    seen.add(serialised);
                }
            }
            merged[key] = existingValue;
            continue;
        }
        if (typeof existingValue === "object" && typeof value === "object") {
            merged[key] = mergeNotePayload(existingValue, value);
            continue;
        }
        merged[key] = value;
    }
    return merged;
}

/**
 * 构建笔记的“识别 key”，用于判断是否应与已有笔记合并。
 */
function selectNoteIdentity(candidate) {
    const type = candidate.type;
    const { name, title } = candidate;
    if (type === "character") {
        return (name || title || "").toLowerCase();
    }
    if (type === "event") {
        return (candidate.id || title || "").toLowerCase();
    }
    return (title || name || "").toLowerCase();
}

/**
 * 清理对象中无效的字符串字段，生成更精简的摘要。
 */
function compactStringRecord(record) {
    if (!record || typeof record !== "object") return undefined;
    const entries = Object.entries(record)
        .map(([key, value]) => {
            if (typeof value === "string") {
                const trimmed = value.trim();
                return trimmed.length > 0 ? [key, trimmed] : null;
            }
            if (value === null || value === undefined) return null;
            return [key, value];
        })
        .filter(Boolean);
    if (entries.length === 0) return undefined;
    return Object.fromEntries(entries);
}

/**
 * 合并最新抽取的笔记与已有笔记，并记录来源信息。
 */
function mergeNotes(existingNotes, candidateNotes, context) {
    const now = Date.now();
    const lookup = new Map(existingNotes.map(note => [`${note.type}:${selectNoteIdentity(note)}`, note]));
    const merged = [...existingNotes];
    const upserts = [];

    for (const candidate of candidateNotes) {
        const identity = `${candidate.type}:${selectNoteIdentity(candidate)}`;
        const tags = normaliseTags(candidate.tags);
        const synopsis = candidate.synopsis || candidate.summary || candidate.description || candidate.title || "";
        const title = candidate.title || candidate.name || candidate.summary || candidate.id || "note";
        const payload = candidate.payload || candidate.appearance || candidate.details || {};
        const source = {
            excerptFingerprint: context.excerptFingerprint,
            runId: context.runId,
            createdAt: now,
            reason: context.reason
        };

        if (lookup.has(identity)) {
            const existing = lookup.get(identity);
            existing.tags = Array.from(new Set([...existing.tags, ...tags]));
            existing.synopsis = synopsis || existing.synopsis;
            existing.payload = mergeNotePayload(existing.payload, payload);
            existing.lastSeenAt = now;
            existing.sources = [...existing.sources, source];
            if (typeof candidate.confidence === "number") {
                existing.confidence = (existing.confidence ?? candidate.confidence);
            }
            upserts.push(existing);
            continue;
        }

        const note = MemoryNoteSchema.parse({
            id: randomUUID(),
            type: candidate.type,
            name: candidate.name,
            title,
            synopsis,
            payload,
            tags,
            evidence: candidate.evidence,
            confidence: candidate.confidence,
            firstSeenAt: now,
            lastSeenAt: now,
            sources: [source]
        });
        lookup.set(identity, note);
        merged.push(note);
        upserts.push(note);
    }

    return { mergedNotes: merged, updatedNotes: upserts };
}

/**
 * 基于笔记列表生成轻量的快照摘要，供 LLM 使用。
 */
function buildSnapshotSummary(session, notes, context = {}) {
    const maxNotes = context.maxNotes ?? 30;
    const noteList = Array.isArray(notes) ? notes.slice(-maxNotes) : [];
    const characterNotes = noteList.filter(note => note.type === "character");
    const eventNotes = noteList.filter(note => note.type === "event");
    const worldNotes = noteList.filter(note => note.type === "world");
    const styleNotes = noteList.filter(note => note.type === "style");
    const metadataThemes = Array.isArray(session.metadata?.themes)
        ? session.metadata.themes
        : undefined;

    const roles = characterNotes.slice(0, context.roleLimit ?? Math.min(8, maxNotes)).map(note => ({
        name: note.name || note.title,
        role: note.payload?.role || note.payload?.position,
        visualCard: note.payload?.visualCard,
        appearance: compactStringRecord(note.payload?.appearance),
        relationships: Array.isArray(note.payload?.relationships) ? note.payload.relationships : [],
        hooks: note.synopsis
    }));

    const timeline = eventNotes
        .sort((a, b) => (a.lastSeenAt ?? 0) - (b.lastSeenAt ?? 0))
        .slice(- (context.timelineLimit ?? Math.min(6, maxNotes)))
        .map(note => ({
            id: note.payload?.id || note.title,
            title: note.title,
            summary: note.synopsis
        }));

    const world = worldNotes.slice(0, context.worldLimit ?? Math.min(6, maxNotes)).map(note => ({
        name: note.title,
        description: note.synopsis
    }));

    const style = styleNotes.slice(0, context.styleLimit ?? Math.min(4, maxNotes)).map(note => ({
        label: note.title,
        description: note.synopsis
    }));

    return MemorySnapshotSummarySchema.parse({
        snapshotId: context.snapshotId,
        sessionId: session.sessionId,
        createdAt: context.createdAt,
        title: session.metadata?.title,
        tone: session.metadata?.tone,
        themes: metadataThemes,
        roles,
        world,
        style,
        timeline,
        meta: {
            noteCount: noteList.length,
            extractedAt: context.extractedAt ?? Date.now(),
            sourceRunId: context.runId,
            reason: context.reason
        }
    });
}

function createSnapshot(session, context) {
    const createdAt = Date.now();
    const snapshotId = context?.snapshotId || `snap-${createdAt}`;
    const summary = buildSnapshotSummary(session, session.notes, {
        snapshotId,
        createdAt,
        runId: context?.runId,
        reason: context?.reason
    });

    const snapshot = MemorySnapshotSchema.parse({
        id: snapshotId,
        sessionId: session.sessionId,
        createdAt,
        noteIds: [],
        summary
    });
    return snapshot;
}

export function calculateExcerptFingerprint(excerptText) {
    return createHash("sha256").update(excerptText || "").digest("hex");
}

/**
 * 将 LLM 抽取结果写入记忆，生成最新快照并返回。
 */
export async function updateMemoryWithExtraction({
    sessionId,
    extraction,
    excerptFingerprint,
    runId,
    reason = "storyboard",
    metadataUpdates
}) {
    const parsedExtraction = MemoryExtractionResultSchema.parse(extraction);
    const session = await loadSession(sessionId);
    const { mergedNotes, updatedNotes } = mergeNotes(session.notes, [
        ...parsedExtraction.characters.map(character => ({
            type: "character",
            name: character.name,
            title: character.name,
            synopsis: character.synopsis,
            payload: {
                role: character.role,
                appearance: character.appearance,
                personality: character.personality,
                relationships: character.relationships,
                notableItems: character.notableItems,
                visualCard: character.visualCard,
                tags: character.tags
            },
            tags: ["character", ...character.tags],
            evidence: character.evidence,
            confidence: character.confidence
        })),
        ...parsedExtraction.events.map(event => ({
            type: "event",
            title: event.title,
            synopsis: event.summary,
            payload: {
                id: event.id,
                tags: event.tags
            },
            tags: ["event", ...event.tags],
            evidence: event.evidence,
            confidence: event.confidence
        })),
        ...parsedExtraction.world.map(world => ({
            type: "world",
            title: world.name,
            synopsis: world.description,
            payload: {
                tags: world.tags
            },
            tags: ["world", ...world.tags],
            evidence: world.evidence,
            confidence: world.confidence
        })),
        ...parsedExtraction.style.map(style => ({
            type: "style",
            title: style.label,
            synopsis: style.description,
            payload: {
                tags: style.tags
            },
            tags: ["style", ...style.tags],
            evidence: style.evidence,
            confidence: style.confidence
        })),
        ...parsedExtraction.notes.map(note => ({
            type: "world",
            title: note.title,
            synopsis: note.summary,
            tags: ["note", ...note.tags],
            evidence: note.evidence,
            confidence: note.confidence
        }))
    ], {
        excerptFingerprint,
        runId,
        reason
    });

    session.notes = mergedNotes;
    const now = Date.now();
    session.metadata = {
        ...session.metadata,
        ...metadataUpdates,
        createdAt: session.metadata?.createdAt ?? now,
        updatedAt: now
    };

    const snapshot = createSnapshot(session, { runId, reason });
    session.snapshots = [...session.snapshots, snapshot];
    session.latestSnapshotId = snapshot.id;

    await persistSession(session);

    return {
        session,
        snapshot,
        snapshotSummary: snapshot.summary,
        updatedNotes
    };
}

export async function getLatestSnapshotSummary(sessionId) {
    const session = await loadSession(sessionId);
    if (!session.latestSnapshotId) return null;
    const snapshot = session.snapshots.find(item => item.id === session.latestSnapshotId);
    return snapshot ? snapshot.summary : null;
}

export async function getSnapshotSummary(sessionId, snapshotId) {
    const session = await loadSession(sessionId);
    const snapshot = session.snapshots.find(item => item.id === snapshotId);
    return snapshot ? snapshot.summary : null;
}

export async function listSnapshots(sessionId) {
    const session = await loadSession(sessionId);
    return session.snapshots.map(snapshot => snapshot.summary);
}

export async function getSessionNotes(sessionId, filter = {}) {
    const session = await loadSession(sessionId);
    const { type } = filter;
    const notes = type ? session.notes.filter(note => note.type === type) : session.notes;
    return notes;
}

/**
 * 清空指定 session 的记忆文件（测试/重置用途）。
 */
export async function resetSessionMemory(sessionId) {
    const filePath = getSessionFilePath(sessionId);
    try {
        await fs.unlink(filePath);
    } catch (err) {
        if (err.code !== "ENOENT") {
            throw err;
        }
    }
}
