import fs from "node:fs/promises";
import path from "node:path";
import { describe, it, expect, beforeAll } from "vitest";
import novelFixtures from "./test-novel.json";

const shouldRun = process.env.VITEST_RUN_PIPELINE === "true";
const describeIntegration = shouldRun ? describe : describe.skip;

let createPipelineContext;
let generateStoryboardStage;
let buildPagePlansStage;
let ensureOutputDirectory;
let generateArtifactsStage;
let persistStoryboardStage;
let runPipeline;

if (shouldRun) {
    ({
        createPipelineContext,
        generateStoryboardStage,
        buildPagePlansStage,
        ensureOutputDirectory,
        generateArtifactsStage,
        persistStoryboardStage,
        runPipeline
    } = await import("@/server/pipline/run"));
}

const toPositiveInt = (value, fallback) => {
    const n = Number.parseInt(value, 10);
    return Number.isFinite(n) && n > 0 ? n : fallback;
};

const CHINESE_DIGITS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

function toChineseNumeral(value) {
    const n = Number.parseInt(value, 10);
    if (!Number.isFinite(n) || n <= 0) return "";
    if (n <= 10) {
        return n === 10 ? "十" : CHINESE_DIGITS[n];
    }
    if (n < 20) {
        const remainder = n - 10;
        return `十${remainder === 0 ? "" : CHINESE_DIGITS[remainder]}`;
    }
    if (n < 100) {
        const tens = Math.floor(n / 10);
        const ones = n % 10;
        const tensPart = tens === 1 ? "十" : `${CHINESE_DIGITS[tens]}十`;
        const onesPart = ones === 0 ? "" : CHINESE_DIGITS[ones];
        return `${tensPart}${onesPart}`;
    }
    return `${n}`;
}

function selectNovelSource(fixtures) {
    if (!Array.isArray(fixtures) || fixtures.length === 0) {
        throw new Error("测试数据 test-novel.json 缺少条目");
    }

    const novelName = (process.env.VITE_TEST_NOVEL_NAME || process.env.VITEST_TEST_NOVEL_NAME || "").trim();
    const requestedChaptersRaw = process.env.VITE_TEST_NOVEL_LIST || process.env.VITEST_TEST_NOVEL_LIST || "";

    const novelEntry = novelName
        ? fixtures.find(item => item.name === novelName)
        : fixtures[0];

    if (!novelEntry) {
        throw new Error(`无法在测试数据中找到名为「${novelName}」的小说，请检查 VITE_TEST_NOVEL_NAME 设置`);
    }

    const allChapters = Array.isArray(novelEntry.novel) ? novelEntry.novel : [];
    if (allChapters.length === 0) {
        throw new Error(`小说「${novelEntry.name}」缺少章节内容`);
    }

    const requestedTitles = requestedChaptersRaw
        .split(",")
        .map(title => title.trim())
        .filter(Boolean);

    let selectedChapters = allChapters;
    if (requestedTitles.length > 0) {
        const chapterMap = new Map(allChapters.map(chapter => [chapter.title, chapter]));
        allChapters.forEach((chapter, index) => {
            const idx = index + 1;
            const trimmed = chapter.title?.trim?.() || "";
            if (trimmed && !chapterMap.has(trimmed)) {
                chapterMap.set(trimmed, chapter);
            }
            const compact = trimmed.replace(/\s+/g, "");
            if (compact && !chapterMap.has(compact)) {
                chapterMap.set(compact, chapter);
            }
            chapterMap.set(String(idx), chapter);
            const digitKey = `第${idx}章`;
            if (!chapterMap.has(digitKey)) {
                chapterMap.set(digitKey, chapter);
            }
            const chineseNumeral = toChineseNumeral(idx);
            if (chineseNumeral) {
                const chineseKey = `第${chineseNumeral}章`;
                if (!chapterMap.has(chineseKey)) {
                    chapterMap.set(chineseKey, chapter);
                }
                if (!chapterMap.has(chineseNumeral)) {
                    chapterMap.set(chineseNumeral, chapter);
                }
            }
        });
        selectedChapters = requestedTitles.map(title => {
            const trimmed = title.trim();
            const candidates = [
                trimmed,
                trimmed.replace(/\s+/g, ""),
                `第${trimmed}章`
            ];
            const numericCandidate = Number.parseInt(trimmed, 10);
            if (Number.isFinite(numericCandidate)) {
                candidates.push(String(numericCandidate));
                candidates.push(`第${numericCandidate}章`);
                const chineseForm = toChineseNumeral(numericCandidate);
                if (chineseForm) {
                    candidates.push(chineseForm);
                    candidates.push(`第${chineseForm}章`);
                }
            }

            let chapter;
            for (const key of candidates) {
                if (chapterMap.has(key)) {
                    chapter = chapterMap.get(key);
                    break;
                }
            }
            if (!chapter) {
                throw new Error(`在小说「${novelEntry.name}」中找不到标题为「${title}」的章节，请检查 VITE_TEST_NOVEL_LIST`);
            }
            return chapter;
        });
    }

    const selectedTitles = selectedChapters.map(chapter => chapter.title);
    const combinedText = selectedChapters
        .map(chapter => `${chapter.title}\n${chapter.text}`)
        .join("\n\n");

    return {
        name: novelEntry.name,
        chapters: selectedChapters,
        titles: selectedTitles,
        text: combinedText
    };
}

const selectedNovel = shouldRun ? selectNovelSource(novelFixtures) : null;
const novelText = selectedNovel ? selectedNovel.text : "";
const requestedStyle = process.env.VITEST_PAGE_STYLE || undefined;
const requestedSize = process.env.VITEST_PAGE_SIZE || undefined;
const requestedImageCount = toPositiveInt(process.env.VITEST_PAGE_IMAGE_COUNT, 1);
const samplePageCount = toPositiveInt(process.env.VITEST_PAGE_SAMPLE_COUNT, 1);
const parallelLimit = toPositiveInt(process.env.VITEST_PARALLEL_LIMIT, 2);
const sequentialPages = process.env.VITEST_PIPELINE_SEQUENTIAL === "true";
const dumpDir = path.join(process.cwd(), "public", "debug", "pipeline-tests");

const rawOptions = {
    pageStyle: requestedStyle,
    pageSize: requestedSize,
    pageImageCount: requestedImageCount,
    sequentialPages,
    parallelLimit
};

describeIntegration("流水线阶段化验证", () => {
    beforeAll(async () => {
        if (!process.env.DOUBAO_API_KEY) {
            throw new Error("请设置 DOUBAO_API_KEY 后再运行集成测试");
        }
        await fs.mkdir(dumpDir, { recursive: true });
    });

    let cachedContext;
    let storyboardStage;
    let pagePlans;
    let outDir;

    const ensureContext = () => {
        if (!cachedContext) {
            cachedContext = createPipelineContext(rawOptions);
        }
        return cachedContext;
    };

    const ensureStoryboardStage = async () => {
        if (!storyboardStage) {
            storyboardStage = await generateStoryboardStage(novelText, ensureContext());
        }
        return storyboardStage;
    };

    const ensurePagePlans = async () => {
        if (!pagePlans) {
            const stage = await ensureStoryboardStage();
            pagePlans = buildPagePlansStage(
                stage.storyboard,
                stage.resolvedPageSize,
                stage.panelTotal,
                ensureContext().logger
            );
        }
        return pagePlans;
    };

    const ensureOutDir = async () => {
        if (!outDir) {
            outDir = await ensureOutputDirectory(ensureContext().runId, ensureContext().logger);
        }
        return outDir;
    };

    it("步骤1：生成分镜", async () => {
        const stage = await ensureStoryboardStage();
        const { storyboard } = stage;

        expect(storyboard.pages.length).toBeGreaterThanOrEqual(1);
        expect(storyboard.roles.length).toBeGreaterThan(0);

        await fs.writeFile(
            path.join(dumpDir, "step1-storyboard.json"),
            JSON.stringify({ selectedNovel, stage }, null, 2),
            "utf8"
        );
    });

    it("步骤2：构建页面计划", async () => {
        const stage = await ensureStoryboardStage();
        const plans = await ensurePagePlans();

        expect(plans.length).toBe(stage.pageCount);
        expect(plans[0].basePrompt).toContain(stage.resolvedPageSize);

        await fs.writeFile(
            path.join(dumpDir, "step2-page-plans.json"),
            JSON.stringify({ selectedNovel, plans }, null, 2),
            "utf8"
        );
    });

    it("步骤3：生成页面图像产物", async () => {
        const context = ensureContext();
        const stage = await ensureStoryboardStage();
        const plans = await ensurePagePlans();

        const subset = plans.slice(0, Math.min(samplePageCount, plans.length));
        expect(subset.length).toBeGreaterThan(0);

        const directory = await ensureOutDir();
        const pageArtifacts = await generateArtifactsStage(
            subset,
            stage.resolvedPageSize,
            context,
            directory
        );

        expect(pageArtifacts.length).toBe(subset.length);
        expect(pageArtifacts.every(item => item.urls.length > 0)).toBe(true);
        expect(pageArtifacts.every(item => item.files.length > 0)).toBe(true);
        expect(pageArtifacts.every(item => typeof item.script?.prompt === "string")).toBe(true);
        expect(pageArtifacts.every(item => Number.isInteger(item.script?.planIdx))).toBe(true);
        expect(pageArtifacts.every(item => Array.isArray(item.references))).toBe(true);

        const storyboardPath = await persistStoryboardStage(stage.storyboard, stage.resolvedPageSize, directory, context);
        expect(storyboardPath.endsWith("storyboard.json")).toBe(true);

        await fs.writeFile(
            path.join(dumpDir, "step3-page-artifacts.json"),
            JSON.stringify({ selectedNovel, pageArtifacts }, null, 2),
            "utf8"
        );
    });
});

describeIntegration("流水线整体验证", () => {
    beforeAll(async () => {
        if (!process.env.DOUBAO_API_KEY) {
            throw new Error("请设置 DOUBAO_API_KEY 后再运行集成测试");
        }
        await fs.mkdir(dumpDir, { recursive: true });
    });

    it("执行 runPipeline", async () => {
        const result = await runPipeline(novelText, rawOptions);

        expect(result.pages).toBeGreaterThanOrEqual(1);
        expect(result.pageArtifacts.length).toBeGreaterThan(0);
        expect(result.pageArtifacts.every(item => item.urls.length > 0)).toBe(true);
        expect(result.pageArtifacts.every(item => item.files.length > 0)).toBe(true);
        expect(result.pageArtifacts.every(item => typeof item.script?.prompt === "string")).toBe(true);
        expect(result.pageArtifacts.every(item => Number.isInteger(item.script?.planIdx))).toBe(true);
        expect(result.pageArtifacts.every(item => Array.isArray(item.references))).toBe(true);
        expect(Array.isArray(result.pagePlans)).toBe(true);
        expect(result.pagePlans.length).toBe(result.pages);
        expect(result.pagePlans.every(plan => typeof plan.basePrompt === "string")).toBe(true);
        expect(result.durations?.totalMs).toBeGreaterThan(0);
        expect(result.durations?.scriptMs).toBeGreaterThanOrEqual(0);
        expect(result.durations?.imageMs).toBeGreaterThanOrEqual(0);

        if (result.storyboardPath) {
            expect(result.storyboardPath.endsWith("storyboard.json")).toBe(true);
        }

        const outDirRelative = result.outDir.replace(/^\//, "");
        const absoluteOutDir = path.join(process.cwd(), "public", outDirRelative);
        const storyboardPath = path.join(absoluteOutDir, "storyboard.json");
        const storyboardJson = await fs.readFile(storyboardPath, "utf8");
        const persistedStoryboard = JSON.parse(storyboardJson);

        expect(persistedStoryboard.pages.length).toBe(result.pages);
        expect(persistedStoryboard.pages.every(page => page.size === result.pageSize)).toBe(true);

        await fs.writeFile(
            path.join(dumpDir, "pipeline-storyboard.json"),
            JSON.stringify({ selectedNovel, storyboard: persistedStoryboard }, null, 2),
            "utf8"
        );
        await fs.writeFile(
            path.join(dumpDir, "pipeline-artifacts.json"),
            JSON.stringify({ selectedNovel, pageArtifacts: result.pageArtifacts }, null, 2),
            "utf8"
        );
    });
});
