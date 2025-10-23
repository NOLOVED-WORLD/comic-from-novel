"use client";
import {useMemo, useState} from "react";

export default function Home() {
    const [novel, setNovel] = useState("");
    const [loading, setLoading] = useState(false);
    const [pageStyle, setPageStyle] = useState("manga-bw");
    const [pageSize, setPageSize] = useState("1080X5400");
    const [out, setOut] = useState(null);
    const [status, setStatus] = useState("");
    const [statusType, setStatusType] = useState("info");
    const [sessionId, setSessionId] = useState(null);
    const [latestRunId, setLatestRunId] = useState(null);

    const maxChars = 10000;
    const novelLength = novel.length;
    const remainingChars = Math.max(maxChars - novelLength, 0);

    const canSubmit = !loading && novel.trim().length > 0;

    const pageArtifacts = useMemo(() => {
        if (!out?.pageArtifacts || !Array.isArray(out.pageArtifacts)) return [];
        return out.pageArtifacts;
    }, [out]);
    const outputDirHint = useMemo(() => {
        if (!pageArtifacts.length) return null;
        const firstPath = pageArtifacts[0]?.files?.[0]?.path;
        if (typeof firstPath !== "string") return null;
        const trimmed = firstPath.trim();
        if (!trimmed) return null;
        const lastSlash = trimmed.lastIndexOf("/");
        return lastSlash > 0 ? trimmed.slice(0, lastSlash) : trimmed;
    }, [pageArtifacts]);

    const loadingPlaceholderCount = out?.pages && out.pages > 0 ? out.pages : 1;

    async function onGen() {
        setStatus("正在向模型请求分镜与画面，请耐心等待……");
        setStatusType("info");
        setLoading(true);
        setOut(null);
        try {
            const payload = {
                excerptText: novel,
                pageStyle,
                pageSize
            };
            if (sessionId) {
                payload.sessionId = sessionId;
            }
            const res = await fetch("/api/run", {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "failed");
            setOut(data);
            setSessionId(data.sessionId || sessionId || null);
            setLatestRunId(data.runId || null);
            setStatus(`生成完成！共 ${data.pages} 张竖版长图（含 ${data.panels} 个分镜），绘制分辨率 ${data.pageSize || pageSize}。Session: ${data.sessionId || sessionId || "-"}；Run: ${data.runId || "-"}`);
            setStatusType("success");
        } catch (e) {
            setStatus(`生成失败：${String(e.message || e)}`);
            setStatusType("error");
        } finally {
            setLoading(false);
        }
    }


    return (
        <div className="app-shell">
            <div className="app-card">
                <header>
                    <h1 className="page-title">小说转漫画工作坊</h1>
                    <p className="page-subtitle">
                        粘贴你的故事，我们会自动拆分分镜、生成角色造型并调用豆包 Seedream 绘制竖版漫画长图。
                        默认串行生成，保障角色造型与剧情走向的一致性。
                    </p>
                </header>
                <div className="form-grid">
                    <div className="control-group">
                        <label className="control-label">
                            小说正文
                            <span className="control-help">系统自动截断到 10,000 字符内，当前 {novelLength} 字。</span>
                        </label>
                        <textarea
                            value={novel}
                            onChange={e => setNovel(e.target.value)}
                            placeholder="例如：描写主角在游乐园里遇见老友的段落，记得提供对话与场景细节。"
                            className="textarea"
                            maxLength={20000}
                        />
                        <span className="control-help">
                            建议：包含角色姓名、外观、场景氛围与关键动作能帮助 DeepSeek 拆分更准确的分镜。
                            还可加入对白以生成对话气泡内容。
                        </span>
                        {remainingChars <= 3000 && (
                            <span className="control-help">提示：距离截断上限还剩 {remainingChars} 字。</span>
                        )}
                    </div>
                    <div className="toolbar">
                        <div className="control-group">
                            <label className="control-label" htmlFor="pageStyle">分镜风格</label>
                            <select
                                id="pageStyle"
                                value={pageStyle}
                                onChange={e => setPageStyle(e.target.value)}
                                className="select"
                            >
                                <option value="manga-bw">黑白日式漫画风</option>
                                <option value="manga-color">彩色漫画（彩稿/彩页）风</option>
                                <option value="cartoon">美式卡通</option>
                                <option value="watercolor">水彩插画风漫画</option>
                            </select>
                            <span className="control-help">DeepSeek 将根据该风格设定分镜提示。</span>
                        </div>
                        <div className="control-group">
                            <label className="control-label" htmlFor="pageSize">输出分辨率</label>
                            <select
                                id="pageSize"
                                value={pageSize}
                                onChange={e => setPageSize(e.target.value.toUpperCase())}
                                className="select"
                            >
                                <option value="1080X5400">1080x5400（竖版标准(1:5)，推荐）</option>
                                <option value="2048X2048">2048x2048（1:1）</option>
                                <option value="2560X1440">2560x1440（16:9）</option>
                            </select>
                            <span className="control-help">竖版长条画幅，建议 1080x5400 适配移动端阅读。</span>
                        </div>
                    </div>
                    <div className="toolbar" style={{justifyContent: "space-between", alignItems: "center"}}>
                        <button
                            onClick={onGen}
                            disabled={!canSubmit}
                            className="primary-button"
                            type="button"
                        >
                            {loading && <span className="loader" aria-hidden="true" />}
                            {loading ? "生成中…" : "生成分镜与画面"}
                        </button>
                        <span className="control-help">
                            点击后会串联 DeepSeek 分镜 + 豆包 Seedream 画面生成，全程约需 5~10 分钟。
                        </span>
                    </div>
                </div>

                {status && (
                    <div className={`status-banner ${statusType === "error" ? "error" : statusType === "success" ? "success" : ""}`}>
                        {status}
                    </div>
                )}

                {loading && (
                    <div className="panel-grid" aria-live="polite">
                        {Array.from({length: loadingPlaceholderCount}).map((_, idx) => (
                            <div className="panel-card" key={`loading-${idx}`}>
                                <div className="skeleton" />
                                <span className="panel-meta">
                                    正在绘制{loadingPlaceholderCount > 1 ? `第 ${idx + 1} 张` : ""}竖版长图…
                                </span>
                            </div>
                        ))}
                    </div>
                )}

                {!loading && !out && (
                    <div className="status-banner" style={{marginTop: 28}}>
                        💡 小贴士：可以先选 1~2 段短篇试跑，确认人物造型后再生成整章内容。
                        如果想保持角色一致，可在下一次提交时保留角色描述与服装关键词。
                    </div>
                )}

                {!loading && out && (
                    <>
                        <div className="status-banner success" style={{marginTop: 28}}>
                            已生成 {out.pages} 张漫画页面（共 {out.panels} 个分镜）。
                            {outputDirHint
                                ? `主要文件写入 ${outputDirHint}，下方可直接预览。`
                                : "产物已写入公共目录，可通过下方预览访问。"}
                            分辨率 {out.pageSize || pageSize}，生成模式为 {out.sequentialPages ? "串行" : "并行"}。
                            剧本阶段 {((out.durations?.scriptMs ?? 0) / 1000).toFixed(2)} s，图像阶段 {((out.durations?.imageMs ?? 0) / 1000).toFixed(2)} s，总耗时 {((out.durations?.totalMs ?? 0) / 1000).toFixed(2)} s。
                            <br />
                            当前 Session ID：{sessionId || out.sessionId || "-"}；最新 Run ID：{latestRunId || out.runId || "-"}
                        </div>
                        <div className="panel-grid">
                            {pageArtifacts.length ? pageArtifacts.map(page => (
                                <div className="panel-card" key={`page-${page.pageIndex}`}>
                                    <h3>第 {page.pageIndex} 张页面</h3>
                                    {(page.files || []).map((file, idx) => (
                                        <figure key={`file-${page.pageIndex}-${idx}`}>
                                            <img
                                                src={file.path}
                                                alt={`第 ${page.pageIndex} 张页面`}
                                                loading="lazy"
                                            />
                                            <figcaption className="panel-meta">
                                                保存路径：{file.path}
                                            </figcaption>
                                        </figure>
                                    ))}
                                </div>
                            )) : (
                                <div className="panel-card" key="placeholder">
                                    <h3>暂无页面产物</h3>
                                    <p className="panel-meta">生成任务完成但未返回图像文件，请检查后端日志。</p>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>
        </div>
    );

}
