"use client"
import { useEffect, useState, useRef } from "react"
import Image from 'next/image'
import PageEditModal from './PageEditModal'

export default function ComicReaderDrawer({ open, onClose, images, currentIndex, setCurrentIndex, sessionId, messageId, onSave }) {
  // Keep a normalized src list that includes a cache-busting version param when possible.
  const [normalized, setNormalized] = useState([])

  useEffect(() => {
    const now = Date.now()
    const list = (images || []).map((img) => {
      const raw = img?.files?.[0]?.path || (typeof img === 'string' ? img : '')
      const base = /^https?:\/\//i.test(raw) ? raw : `/${raw.replace(/^\/+/, '').replace(/^public\//, '')}`
      // prefer a stable version if provided (seed or updatedAt), fallback to timestamp when images change
      const meta = img?.files?.[0]?.meta
      const version = meta?.seed ?? meta?.updatedAt ?? now
      return base + (base.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(version)
    })
    setNormalized(list)
  }, [images])

  // Use local index state so navigation isn't affected by parent re-renders.
  const [localIndex, setLocalIndex] = useState(currentIndex || 0)
  const scrollRef = useRef(null)

  // When opening or when parent provides a new index, sync the local index
  useEffect(() => {
    if (open) setLocalIndex(currentIndex || 0)
  }, [open, currentIndex])

  // When the localIndex changes, scroll the reader content to the top
  useEffect(() => {
    if (scrollRef.current) {
      // Prefer smooth behavior only if wanted; use instant to avoid jumping animations
      try {
        scrollRef.current.scrollTo({ top: 0, behavior: 'auto' })
      } catch (e) {
        scrollRef.current.scrollTop = 0
      }
    }
  }, [localIndex])

  const currentImage = normalized[localIndex]

  const [previewSrc, setPreviewSrc] = useState(currentImage)
  const [editOpen, setEditOpen] = useState(false)
  const [editingPage, setEditingPage] = useState(null)
  const [regenerating, setRegenerating] = useState(false)
  const [regeneratedArtifact, setRegeneratedArtifact] = useState(null)
  const [isImageLoading, setIsImageLoading] = useState(true)

  // keep preview in sync with changes (use normalized list when images update)
  useEffect(() => {
    setPreviewSrc(normalized[localIndex] || currentImage)
  }, [normalized, localIndex, currentImage])

  // when preview src changes, show loading state
  useEffect(() => {
    setIsImageLoading(true)
  }, [previewSrc])

  // Keep body scroll enabled so left-side app remains scrollable.
  useEffect(() => {
    if (open) {
      document.body.classList.add('reader-open')
    } else {
      document.body.classList.remove('reader-open')
    }
    // cleanup in case component unmounts
    return () => {
      document.body.classList.remove('reader-open')
    }
  }, [open])

  if (!open) return null

  const prev = () => setLocalIndex((i) => (i > 0 ? i - 1 : normalized.length - 1))
  const next = () => setLocalIndex((i) => (i < normalized.length - 1 ? i + 1 : 0))

  

  return (
  // Right-side reader (fixed). Left app remains interactive beneath because we don't render an overlay.
  <div className="fixed right-0 top-0 bottom-0 z-50 w-2/5 h-full">
      <div className="relative w-full h-full bg-white shadow-2xl p-4 overflow-y-auto">

        {/* 右上角按钮组：导出、编辑、关闭（统一样式） */}
        <div className="fixed top-3 right-3 z-50 flex items-center gap-2">
          <button
            title="导出当前图片"
            onClick={async () => {
              try {
                const url = previewSrc
                const res = await fetch(url)
                const blob = await res.blob()
                const a = document.createElement('a')
                a.href = URL.createObjectURL(blob)
                a.download = `page_${localIndex + 1}.jpg`
                document.body.appendChild(a)
                a.click()
                a.remove()
              } catch (e) {
                console.error('导出图片失败', e)
              }
            }}
            className="w-10 h-10 flex items-center justify-center bg-white rounded-full shadow border border-gray-200 text-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-purple-300"
          >
            <span aria-hidden>⤓</span>
          </button>

          <button
            title="编辑脚本"
            onClick={async () => {
              // open edit modal: fetch storyboard.json and load page
              try {
                const match = (normalized[localIndex] || '').match(/\/comics\/([^\/]+)\/runs\/([^\/]+)\//)
                if (!match) throw new Error('无法解析运行路径')
                const sessionSlug = match[1]
                const runSlug = match[2]
                const storyboardUrl = `/comics/${sessionSlug}/runs/${runSlug}/storyboard.json`
                const resp = await fetch(storyboardUrl)
                if (!resp.ok) throw new Error('未能加载 storyboard.json')
                const storyboard = await resp.json()
                const page = storyboard.pages?.[localIndex]
                if (!page) throw new Error('storyboard 中未找到对应页面')
                setEditingPage(JSON.parse(JSON.stringify(page)))
                setEditOpen(true)
              } catch (e) {
                console.error('打开编辑器失败', e)
                alert('打开编辑器失败：' + String(e.message || e))
              }
            }}
            className="w-10 h-10 flex items-center justify-center bg-white rounded-full shadow border border-gray-200 text-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-purple-300"
          >
            <span aria-hidden>✎</span>
          </button>

          <button
            aria-label="关闭漫画阅读器"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center bg-white rounded-full shadow border border-gray-200 text-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-purple-300"
          >
            <span className="text-base font-semibold">✕</span>
          </button>
        </div>

        {/* 固定加载蒙版：覆盖整个阅读器区域并居中显示加载动画，不随滚动 */}
        {isImageLoading && (
          <div className="fixed right-0 top-0 bottom-0 w-2/5 z-60 flex items-center justify-center bg-gray-200 bg-opacity-60">
            <div className="flex flex-col items-center gap-3">
              <div className="w-12 h-12 border-4 border-gray-300 border-t-purple-600 rounded-full animate-spin" />
              <div className="text-gray-800 font-medium">图片加载中…</div>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto" ref={scrollRef}>
          {previewSrc ? (
            <div className="relative w-full mb-4">
              {/* 使用 next/image 提升加载体验；priority 提升首屏感受；unoptimized 保持不依赖外部配置 */}
              <Image
                src={previewSrc}
                alt={`漫画第 ${localIndex + 1} 页`}
                width={1600}
                height={1200}
                className="w-full h-auto rounded-lg shadow"
                unoptimized
                priority
                onLoadingComplete={() => setIsImageLoading(false)}
              />

              {/* 加载中的遮罩已迁移到阅读器层级，使用 fixed 覆盖并保持在视口中间（不随滚动） */}
            </div>
          ) : (
            <div className="w-full h-64 flex items-center justify-center text-gray-400">无图片</div>
          )}
        </div>

        {/* 操作按钮已合并到右上角按钮组 */}

        <div className="flex justify-between items-center mt-3">
          <button
            onClick={prev}
            className="bg-gray-200 px-4 py-2 rounded-lg hover:bg-gray-300"
          >
            上一页
          </button>
          <span className="text-gray-600 text-sm">
            第 {localIndex + 1} / {normalized.length} 页
          </span>
          <button
            onClick={next}
            className="bg-gray-200 px-4 py-2 rounded-lg hover:bg-gray-300"
          >
            下一页
          </button>
        </div>
        {/* 编辑弹窗（独立组件） */}
        <PageEditModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          editingPage={editingPage}
          setEditingPage={setEditingPage}
          previewSrc={previewSrc}
          setPreviewSrc={setPreviewSrc}
          localIndex={localIndex}
          normalized={normalized}
          sessionId={sessionId}
          onSave={onSave}
        />
      </div>
    </div>
  )
}
