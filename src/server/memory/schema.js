import { z } from "zod";

export const MemoryNoteSourceSchema = z.object({
    excerptFingerprint: z.string().optional(),
    runId: z.string().optional(),
    snapshotId: z.string().optional(),
    reason: z.string().optional(),
    createdAt: z.number().int().optional()
}).strict();

export const MemoryNoteSchema = z.object({
    id: z.string(),
    type: z.enum(["character", "event", "world", "style", "object"]),
    name: z.string().optional(),
    title: z.string(),
    synopsis: z.string(),
    payload: z.record(z.string(), z.any()).default({}),
    tags: z.array(z.string()).default([]),
    evidence: z.string().optional(),
    confidence: z.number().min(0).max(1).optional(),
    firstSeenAt: z.number().int(),
    lastSeenAt: z.number().int(),
    sources: z.array(MemoryNoteSourceSchema).default([])
}).strict();

export const MemorySnapshotSummaryRoleSchema = z.object({
    name: z.string(),
    role: z.string().optional(),
    visualCard: z.string().optional(),
    appearance: z.object({
        physique: z.string().optional(),
        features: z.string().optional(),
        attire: z.string().optional(),
        palette: z.string().optional()
    }).partial().optional(),
    relationships: z.array(z.object({
        target: z.string(),
        dynamic: z.string()
    })).default([]).optional(),
    hooks: z.string().optional()
}).strict();

export const MemorySnapshotSummaryEventSchema = z.object({
    id: z.string(),
    title: z.string(),
    summary: z.string()
}).strict();

export const MemorySnapshotSummarySchema = z.object({
    snapshotId: z.string(),
    sessionId: z.string(),
    createdAt: z.number().int(),
    title: z.string().optional(),
    tone: z.string().optional(),
    themes: z.array(z.string()).optional(),
    roles: z.array(MemorySnapshotSummaryRoleSchema).default([]),
    world: z.array(z.object({
        name: z.string(),
        description: z.string()
    })).default([]),
    style: z.array(z.object({
        label: z.string(),
        description: z.string()
    })).default([]),
    timeline: z.array(MemorySnapshotSummaryEventSchema).default([]),
    meta: z.record(z.string(), z.any()).default({})
}).strict();

export const MemorySnapshotSchema = z.object({
    id: z.string(),
    sessionId: z.string(),
    createdAt: z.number().int(),
    noteIds: z.array(z.string()).default([]),
    summary: MemorySnapshotSummarySchema
}).strict();

export const MemorySessionSchema = z.object({
    sessionId: z.string(),
    notes: z.array(MemoryNoteSchema).default([]),
    snapshots: z.array(MemorySnapshotSchema).default([]),
    latestSnapshotId: z.string().optional(),
    metadata: z.object({
        title: z.string().optional(),
        tags: z.array(z.string()).default([]),
        createdAt: z.number().int().optional(),
        updatedAt: z.number().int().optional()
    }).default({})
}).strict();

export const MemoryExtractionCharacterSchema = z.object({
    name: z.string(),
    role: z.string().optional(),
    synopsis: z.string(),
    visualCard: z.string().optional(),
    appearance: z.object({
        physique: z.string().optional(),
        features: z.string().optional(),
        attire: z.string().optional(),
        palette: z.string().optional()
    }).partial().optional(),
    personality: z.object({
        traits: z.array(z.string()).default([]),
        motivations: z.string().optional(),
        conflict: z.string().optional(),
        voice: z.string().optional()
    }).partial().optional(),
    relationships: z.array(z.object({
        target: z.string(),
        dynamic: z.string()
    })).default([]),
    notableItems: z.preprocess(
        value => value == null ? undefined : value,
        z.string().optional()
    ),
    tags: z.array(z.string()).default([]),
    evidence: z.string().optional(),
    confidence: z.number().min(0).max(1).optional()
}).strict();

export const MemoryExtractionEventSchema = z.object({
    id: z.string(),
    title: z.string(),
    summary: z.string(),
    tags: z.array(z.string()).default([]),
    evidence: z.string().optional(),
    confidence: z.number().min(0).max(1).optional()
}).strict();

export const MemoryExtractionWorldSchema = z.object({
    name: z.string(),
    description: z.string(),
    tags: z.array(z.string()).default([]),
    evidence: z.string().optional(),
    confidence: z.number().min(0).max(1).optional()
}).strict();

export const MemoryExtractionStyleSchema = z.object({
    label: z.string(),
    description: z.string(),
    tags: z.array(z.string()).default([]),
    evidence: z.string().optional(),
    confidence: z.number().min(0).max(1).optional()
}).strict();

export const MemoryExtractionResultSchema = z.object({
    characters: z.array(MemoryExtractionCharacterSchema).default([]),
    events: z.array(MemoryExtractionEventSchema).default([]),
    world: z.array(MemoryExtractionWorldSchema).default([]),
    style: z.array(MemoryExtractionStyleSchema).default([]),
    notes: z.array(z.object({
        title: z.string(),
        summary: z.string(),
        tags: z.array(z.string()).default([]),
        evidence: z.string().optional(),
        confidence: z.number().min(0).max(1).optional()
    })).default([])
}).strict();
