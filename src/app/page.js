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

    const maxChars = 10000;
    const novelLength = novel.length;
    const remainingChars = Math.max(maxChars - novelLength, 0);

    const canSubmit = !loading && novel.trim().length > 0;

    const pageArtifacts = useMemo(() => {
        if (!out?.pageArtifacts || !Array.isArray(out.pageArtifacts)) return [];
        return out.pageArtifacts;
    }, [out]);

    const loadingPlaceholderCount = out?.pages && out.pages > 0 ? out.pages : 1;

    async function onGen() {
        setStatus("正在向模型请求分镜与画面，请耐心等待……");
        setStatusType("info");
        setLoading(true);
        setOut(null);
        try {
            const res = await fetch("/api/run", {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({novel, pageStyle, pageSize})
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "failed");
            setOut(data);
            setStatus(`生成完成！共 ${data.pages} 张竖版长图（含 ${data.panels} 个分镜），绘制分辨率 ${data.pageSize || pageSize}。`);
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
                                <option value="manga-bw">黑白漫画（含网点）</option>
                                <option value="manga-color">彩色漫画</option>
                                <option value="cartoon">卡通风格</option>
                                <option value="watercolor">水彩柔和风</option>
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
                                <option value="1080X5400">1080x5400（竖版标准，推荐）</option>
                                <option value="1440X7200">1440x7200（高精度竖版）</option>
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
                            点击后会串联 DeepSeek 分镜 + 豆包 Seedream 画面生成，全程约需 20~60 秒。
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
                            已生成 {out.pages} 张竖版漫画长图（共 {out.panels} 个分镜），文件保存在 {out.outDir}。
                            分辨率 {out.pageSize || pageSize}，生成模式为 {out.sequentialPages ? "串行" : "并行"}。
                        </div>
                        <div className="panel-grid">
                            {(pageArtifacts.length ? pageArtifacts : Array.from({length: out.pages}).map((_, i) => ({
                                pageIndex: i + 1,
                                files: [{path: `${out.outDir}/page_${i + 1}.png`}],
                                urls: []
                            }))).map(page => (
                                <div className="panel-card" key={`page-${page.pageIndex}`}>
                                    <h3>第 {page.pageIndex} 张长图</h3>
                                    {(page.files || []).map((file, idx) => (
                                        <figure key={`file-${page.pageIndex}-${idx}`}>
                                            <img
                                                src={file.path}
                                                alt={`第 ${page.pageIndex} 张长图`}
                                                loading="lazy"
                                            />
                                            <figcaption className="panel-meta">
                                                保存路径：{file.path}
                                            </figcaption>
                                        </figure>
                                    ))}
                                    {(page.urls || []).map((entry, idx) => (
                                        <p className="panel-meta" key={`url-${page.pageIndex}-${idx}`}>
                                            图像 {idx + 1}：<a href={entry.url} target="_blank" rel="noreferrer">{entry.url}</a>
                                        </p>
                                    ))}
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>
        </div>
    );

}
