"use client"
import { useState, useEffect } from "react"

export default function PageEditModal({
  open,
  onClose,
  editingPage,
  setEditingPage,
  previewSrc,
  setPreviewSrc,
  localIndex,
  normalized,
  sessionId,
  onSave
}) {
  const [regenerating, setRegenerating] = useState(false)
  const [regeneratedArtifact, setRegeneratedArtifact] = useState(null)

  useEffect(() => {
    // keep artifact in sync when editingPage changes
    setRegeneratedArtifact(null)
  }, [editingPage])

  if (!open) return null

  const updatePanelField = (pIdx, path, value) => {
    setEditingPage(prev => {
      const copy = JSON.parse(JSON.stringify(prev))
      const parts = path.split('.')
      let cur = copy.panels[pIdx]
      for (let i = 0; i < parts.length - 1; i++) {
        const k = parts[i]
        cur[k] = cur[k] || {}
        cur = cur[k]
      }
      cur[parts[parts.length - 1]] = value
      return copy
    })
  }

  // update top-level page fields, supports nested paths like 'continuity.fromPrevious'
  const updatePageField = (path, value) => {
    setEditingPage(prev => {
      const copy = JSON.parse(JSON.stringify(prev || {}))
      const parts = path.split('.')
      let cur = copy
      for (let i = 0; i < parts.length - 1; i++) {
        const k = parts[i]
        cur[k] = cur[k] || {}
        cur = cur[k]
      }
      cur[parts[parts.length - 1]] = value
      return copy
    })
  }

  const addCharacter = (pIdx) => {
    setEditingPage(prev => {
      const copy = JSON.parse(JSON.stringify(prev))
      copy.panels[pIdx].characters = copy.panels[pIdx].characters || []
      copy.panels[pIdx].characters.push({ name: '', pose: '', expression: '', interaction: '' })
      return copy
    })
  }

  const updateCharacter = (pIdx, cIdx, key, value) => {
    setEditingPage(prev => {
      const copy = JSON.parse(JSON.stringify(prev))
      copy.panels[pIdx].characters = copy.panels[pIdx].characters || []
      copy.panels[pIdx].characters[cIdx] = copy.panels[pIdx].characters[cIdx] || {}
      copy.panels[pIdx].characters[cIdx][key] = value
      return copy
    })
  }

  const removeCharacter = (pIdx, cIdx) => {
    setEditingPage(prev => {
      const copy = JSON.parse(JSON.stringify(prev))
      copy.panels[pIdx].characters = copy.panels[pIdx].characters || []
      copy.panels[pIdx].characters.splice(cIdx, 1)
      return copy
    })
  }

  const doRegenerate = async () => {
    try {
      setRegenerating(true)
      const match = (normalized[localIndex] || '').match(/\/comics\/([^\/]+)\/runs\/([^\/]+)\//)
      if (!match) throw new Error('无法解析运行路径')
      const runSlug = match[2]
      const body = {
        sessionId: sessionId,
        runId: runSlug,
        pageIndex: localIndex + 1,
        page: editingPage,
        pageImageCount: 1,
        contextImages: []
      }
      const res = await fetch('/api/regenerate-page', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || '重新生成失败')
      const newArtifact = data.pageArtifact
      setRegeneratedArtifact(newArtifact)
      const newSrc = `/${(newArtifact.files?.[0]?.path || '').replace(/^\/+/, '').replace(/^public\//, '')}`
      setPreviewSrc(newSrc)
      if (data.page) setEditingPage(data.page)
      // 自动保存并替换父组件中的图片（即时更新对话和抽屉）
      try {
        onSave?.(newArtifact, data.page ?? editingPage, localIndex)
      } catch (e) {
        console.error('自动保存回调失败', e)
      }
    } catch (e) {
      console.error('重新生成失败', e)
      alert('重新生成失败：' + String(e.message || e))
    } finally {
      setRegenerating(false)
    }
  }

  const handleSave = () => {
    if (!regeneratedArtifact) {
      alert('请先点击重新生成并生成新的图片后再保存')
      return
    }
    onSave?.(regeneratedArtifact, editingPage, localIndex)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-black bg-opacity-40">
      <div className="bg-white w-11/12 h-4/5 rounded-lg shadow-lg overflow-hidden flex relative">
        {/* 左：图片预览 */}
        <div className="w-1/2 p-4 overflow-auto">
          <div className="text-sm text-gray-600 mb-2">图片预览</div>
          {previewSrc ? (
            <img src={previewSrc} alt="编辑图片预览" className="w-full h-auto rounded-md shadow" />
          ) : (
            <div className="w-full h-64 flex items-center justify-center text-gray-400">无图片</div>
          )}
        </div>

        {/* 右：脚本编辑区（中文字段） */}
        <div className="w-1/2 p-4 overflow-auto">
          <div className="flex justify-between items-center mb-2">
            <h3 className="text-lg font-medium">页面脚本编辑</h3>
            <button className="text-sm text-gray-500" onClick={onClose}>关闭</button>
          </div>

          {!editingPage ? (
            <div>加载中...</div>
          ) : (
            <div className="space-y-4">
              {/* 页面属性：标题、摘要、时间线、布局、情绪、连贯性 */}
              <div className="border rounded p-3">
                <div className="text-sm font-medium mb-2">页面属性</div>
                <div className="grid grid-cols-1 gap-2 mb-2">
                  <div>
                    <label className="text-xs text-gray-600">标题 (title)</label>
                    <input className="w-full border rounded p-1 text-sm" value={editingPage.title || ''} onChange={(e) => updatePageField('title', e.target.value)} />
                  </div>
                  <div>
                    <label className="text-xs text-gray-600">摘要 (summary)</label>
                    <textarea className="w-full border rounded p-1 text-sm" rows={2} value={editingPage.summary || ''} onChange={(e) => updatePageField('summary', e.target.value)} />
                  </div>
                  <div>
                    <label className="text-xs text-gray-600">时间线 (timeline)</label>
                    <input className="w-full border rounded p-1 text-sm" value={editingPage.timeline || ''} onChange={(e) => updatePageField('timeline', e.target.value)} />
                  </div>
                  <div>
                    <label className="text-xs text-gray-600">布局 (layout)</label>
                    <input className="w-full border rounded p-1 text-sm" value={editingPage.layout || ''} onChange={(e) => updatePageField('layout', e.target.value)} />
                  </div>
                  <div>
                    <label className="text-xs text-gray-600">情绪 (mood)</label>
                    <input className="w-full border rounded p-1 text-sm" value={editingPage.mood || ''} onChange={(e) => updatePageField('mood', e.target.value)} />
                  </div>
                  <div>
                    <label className="text-xs text-gray-600">连贯性 - 来自前文 (continuity.fromPrevious)</label>
                    <input className="w-full border rounded p-1 text-sm" value={(editingPage.continuity && editingPage.continuity.fromPrevious) || ''} onChange={(e) => updatePageField('continuity.fromPrevious', e.target.value)} />
                  </div>
                  <div>
                    <label className="text-xs text-gray-600">连贯性 - 到下一页 (continuity.toNext)</label>
                    <input className="w-full border rounded p-1 text-sm" value={(editingPage.continuity && editingPage.continuity.toNext) || ''} onChange={(e) => updatePageField('continuity.toNext', e.target.value)} />
                  </div>
                </div>
              </div>
              {Array.isArray(editingPage.panels) && editingPage.panels.map((panel, pIdx) => (
                <div key={panel.id} className="border rounded p-3">
                  <div className="text-sm font-medium mb-2">分镜 {pIdx + 1} — {panel.id}</div>

                  <div className="grid grid-cols-2 gap-2 mb-2">
                    <div>
                      <label className="text-xs text-gray-600">镜头类型 (shot)</label>
                      <input className="w-full border rounded p-1 text-sm" value={panel.shot || ''} onChange={(e) => updatePanelField(pIdx, 'shot', e.target.value)} />
                    </div>
                    <div>
                      <label className="text-xs text-gray-600">焦点 (focus)</label>
                      <input className="w-full border rounded p-1 text-sm" value={panel.focus || ''} onChange={(e) => updatePanelField(pIdx, 'focus', e.target.value)} />
                    </div>
                  </div>

                  <div className="mb-2">
                    <div className="text-xs text-gray-600">场景 (setting)</div>
                    <div className="grid grid-cols-2 gap-2 mt-1">
                      {Object.entries({ time: '时间', location: '地点', environment: '环境', lighting: '光线', weather: '天气', props: '道具' }).map(([key, label]) => (
                        <div key={key}>
                          <label className="text-xs text-gray-500">{label}</label>
                          <input className="w-full border rounded p-1 text-sm" value={(panel.setting && panel.setting[key]) || ''} onChange={(e) => updatePanelField(pIdx, `setting.${key}`, e.target.value)} />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mb-2">
                    <div className="text-xs text-gray-600">摄影 (camera)</div>
                    <div className="grid grid-cols-3 gap-2 mt-1">
                      {Object.entries({ angle: '角度', movement: '运动', framing: '构图' }).map(([key, label]) => (
                        <div key={key}>
                          <label className="text-xs text-gray-500">{label}</label>
                          <input className="w-full border rounded p-1 text-sm" value={(panel.camera && panel.camera[key]) || ''} onChange={(e) => updatePanelField(pIdx, `camera.${key}`, e.target.value)} />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mb-2">
                    <label className="text-xs text-gray-600">动作 (action)</label>
                    <input className="w-full border rounded p-1 text-sm" value={panel.action || ''} onChange={(e) => updatePanelField(pIdx, 'action', e.target.value)} />
                  </div>

                  <div className="mb-2">
                    <label className="text-xs text-gray-600">旁白 (narration)</label>
                    <textarea className="w-full border rounded p-1 text-sm" rows={3} value={panel.narration || ''} onChange={(e) => updatePanelField(pIdx, 'narration', e.target.value)} />
                  </div>

                  <div className="mb-2">
                    <div className="flex justify-between items-center mb-1">
                      <div className="text-xs text-gray-600">角色 (characters)</div>
                      <button className="text-sm text-blue-600" onClick={() => addCharacter(pIdx)}>新增角色</button>
                    </div>

                    {(panel.characters || []).map((ch, cIdx) => (
                      <div key={cIdx} className="border rounded p-2 mb-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-xs text-gray-500">姓名</label>
                            <input className="w-full border rounded p-1 text-sm" value={ch.name || ''} onChange={(e) => updateCharacter(pIdx, cIdx, 'name', e.target.value)} />
                          </div>
                          <div>
                            <label className="text-xs text-gray-500">姿态</label>
                            <input className="w-full border rounded p-1 text-sm" value={ch.pose || ''} onChange={(e) => updateCharacter(pIdx, cIdx, 'pose', e.target.value)} />
                          </div>
                          <div>
                            <label className="text-xs text-gray-500">表情</label>
                            <input className="w-full border rounded p-1 text-sm" value={ch.expression || ''} onChange={(e) => updateCharacter(pIdx, cIdx, 'expression', e.target.value)} />
                          </div>
                          <div>
                            <label className="text-xs text-gray-500">互动</label>
                            <input className="w-full border rounded p-1 text-sm" value={ch.interaction || ''} onChange={(e) => updateCharacter(pIdx, cIdx, 'interaction', e.target.value)} />
                          </div>
                        </div>
                        <div className="flex justify-end mt-2">
                          <button className="text-sm text-red-600" onClick={() => removeCharacter(pIdx, cIdx)}>删除角色</button>
                        </div>
                      </div>
                    ))}
                  </div>

                </div>
              ))}

              <div className="flex gap-2 mt-4">
                <button
                  className={`px-4 py-2 rounded text-white ${regenerating ? 'bg-blue-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'}`}
                  onClick={doRegenerate}
                  disabled={regenerating}
                >
                  {regenerating ? '正在生成...' : '重新生成'}
                </button>
              </div>

              {/* 生成中遮罩 */}
              {regenerating && (
                <div className="absolute inset-0 z-70 flex items-center justify-center bg-black bg-opacity-40">
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-12 h-12 border-4 border-gray-300 border-t-purple-600 rounded-full animate-spin" />
                    <div className="text-white">正在重新生成图片，请稍候…</div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
