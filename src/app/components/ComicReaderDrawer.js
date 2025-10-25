"use client"
import { useEffect, useState, useRef } from "react"

export default function ComicReaderDrawer({ open, onClose, images, currentIndex, setCurrentIndex }) {
  useEffect(() => {
    // Keep body scroll enabled so left-side app remains scrollable.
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

  // Normalize images into src strings (support object with files[0].path, plain path, or full URL)
  const normalized = (images || []).map((img) => {
    const raw = img?.files?.[0]?.path || (typeof img === 'string' ? img : '')
    return /^https?:\/\//i.test(raw) ? raw : `/${raw.replace(/^\/+/, '').replace(/^public\//, '')}`
  })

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

  const prev = () => setLocalIndex((i) => (i > 0 ? i - 1 : normalized.length - 1))
  const next = () => setLocalIndex((i) => (i < normalized.length - 1 ? i + 1 : 0))

  return (
    // Right-side reader (fixed). Left app remains interactive beneath because we don't render an overlay.
    <div className="fixed right-0 top-0 bottom-0 z-50 w-1/2 h-full">
      <div className="relative w-full h-full bg-white shadow-2xl p-4 overflow-y-auto">

        {/* 更小且靠近右上角的圆形关闭按钮 */}
        <button
          aria-label="关闭漫画阅读器"
          onClick={onClose}
          className="fixed top-3 right-3 z-50 w-10 h-10 flex items-center justify-center bg-white rounded-full text-gray-700 hover:bg-gray-100  focus:outline-none focus:ring-2 focus:ring-purple-300"
        >
          <span className="text-base font-semibold">✕</span>
        </button>

        <div className="flex-1 overflow-y-auto" ref={scrollRef}>
          {currentImage ? (
            <img
              src={currentImage}
              alt={`漫画第 ${localIndex + 1} 页`}
              className="w-full h-auto rounded-lg shadow mb-4"
            />
          ) : (
            <div className="w-full h-64 flex items-center justify-center text-gray-400">无图片</div>
          )}
        </div>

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
      </div>
    </div>
  )
}
