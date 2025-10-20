"use client";
import {useMemo, useState} from "react";

export default function Home() {

    const [novel, setNovel] = useState("");
    const [loading, setLoading] = useState(false);
    const [panelImageCount, setPanelImageCount] = useState(1);
    const [panelStyle, setPanelStyle] = useState("manga-bw");
    const [panelSize, setPanelSize] = useState("2K");
    const [out, setOut] = useState(null);
    const [status, setStatus] = useState("");
    const [statusType, setStatusType] = useState("info");

    const maxChars = 10000;
    const novelLength = novel.length;
    const remainingChars = Math.max(maxChars - novelLength, 0);

    const canSubmit = !loading && novel.trim().length > 0;

    const panelArtifacts = useMemo(() => {
        if (!out?.panelArtifacts || !Array.isArray(out.panelArtifacts)) return [];
        return out.panelArtifacts;
    }, [out]);

    async function onGen() {
        setStatus("正在向模型请求分镜与画面，请耐心等待……");
        setStatusType("info");
        setLoading(true);
        setOut(null);
        try {
            const res = await fetch("/api/run", {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({novel, panelImageCount, panelStyle, panelSize})
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "failed");
            setOut(data);
            setStatus(`生成完成！共 ${data.panels} 格，每格 ${data.panelImageCount || 1} 张（${data.panelSize || panelSize}）。`);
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
                        粘贴你的故事，我们会自动拆分分镜、生成角色造型并调用豆包 Seedream 绘制漫画画面。
                        支持多变体生成，适合同步挑选最佳画面。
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
                            <label className="control-label" htmlFor="panelImageCount">每格变体数量</label>
                            <input
                                id="panelImageCount"
                                type="number"
                                min={1}
                                max={6}
                                value={panelImageCount}
                                onChange={e => {
                                    const parsed = Number.parseInt(e.target.value, 10);
                                    if (Number.isNaN(parsed)) {
                                        setPanelImageCount(1);
                                        return;
                                    }
                                    setPanelImageCount(Math.min(Math.max(parsed, 1), 6));
                                }}
                                className="input"
                            />
                            <span className="control-help">多生成几张可以挑选最佳风格，也有助于后期修订。</span>
                        </div>
                        <div className="control-group">
                            <label className="control-label" htmlFor="panelStyle">分镜风格</label>
                            <select
                                id="panelStyle"
                                value={panelStyle}
                                onChange={e => setPanelStyle(e.target.value)}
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
                            <label className="control-label" htmlFor="panelSize">输出分辨率</label>
                            <select
                                id="panelSize"
                                value={panelSize}
                                onChange={e => setPanelSize(e.target.value.toUpperCase())}
                                className="select"
                            >
                                <option value="2K">2K（快速预览，推荐）</option>
                                <option value="4K">4K（更清晰，耗时更久）</option>
                            </select>
                            <span className="control-help">豆包官方当前支持 2K / 4K 两档分辨率。</span>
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
                        {Array.from({length: out?.panels || 6}).map((_, idx) => (
                            <div className="panel-card" key={`loading-${idx}`}>
                                <div className="skeleton" />
                                <span className="panel-meta">正在绘制第 {idx + 1} 格画面…</span>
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
                            已生成 {out.panels} 格漫画素材，存储在 {out.outDir}。
                            每格 {out.panelImageCount || 1} 张，分辨率 {out.panelSize || panelSize}。
                        </div>
                        <div className="panel-grid">
                            {(panelArtifacts.length ? panelArtifacts : Array.from({length: out.panels}).map((_, i) => ({
                                panelIndex: i + 1,
                                files: [{path: `${out.outDir}/panel_${i + 1}.png`}],
                                urls: []
                            }))).map(panel => (
                                <div className="panel-card" key={`panel-${panel.panelIndex}`}>
                                    <h3>第 {panel.panelIndex} 格</h3>
                                    {(panel.files || []).map((file, idx) => (
                                        <figure key={`file-${panel.panelIndex}-${idx}`}>
                                            <img
                                                src={file.path}
                                                alt={`第 ${panel.panelIndex} 格 变体 ${idx + 1}`}
                                                loading="lazy"
                                            />
                                            <figcaption className="panel-meta">
                                                保存路径：{file.path}
                                            </figcaption>
                                        </figure>
                                    ))}
                                    {(panel.urls || []).map((entry, idx) => (
                                        <p className="panel-meta" key={`url-${panel.panelIndex}-${idx}`}>
                                            变体 {idx + 1}：<a href={entry.url} target="_blank" rel="noreferrer">{entry.url}</a>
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
