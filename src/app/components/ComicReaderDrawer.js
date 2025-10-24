"use client"
import { useEffect } from "react"

export default function ComicReaderDrawer({ open, onClose, images, currentIndex, setCurrentIndex }) {
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden"
    } else {
      document.body.style.overflow = "auto"
    }
  }, [open])

  if (!open) return null

  const currentImage = images[currentIndex]

  const prev = () => setCurrentIndex((i) => (i > 0 ? i - 1 : images.length - 1))
  const next = () => setCurrentIndex((i) => (i < images.length - 1 ? i + 1 : 0))

  return (
    <div className="fixed inset-0 flex justify-end z-50">
      {/* 背景遮罩 */}
      <div
        className="absolute inset-0 bg-black bg-opacity-40"
        onClick={onClose}
      />

      {/* 抽屉主体 */}
      <div className="relative w-[420px] max-w-full h-full bg-white shadow-2xl p-4 overflow-y-auto rounded-l-2xl flex flex-col">
        <button
          className="absolute top-3 right-3 text-gray-500 hover:text-gray-700 text-lg"
          onClick={onClose}
        >
          ✕
        </button>

        <div className="flex-1 overflow-y-auto">
          <img
            src={currentImage}
            alt={`漫画第 ${currentIndex + 1} 页`}
            className="w-full h-auto rounded-lg shadow mb-4"
          />
        </div>

        <div className="flex justify-between items-center mt-3">
          <button
            onClick={prev}
            className="bg-gray-200 px-4 py-2 rounded-lg hover:bg-gray-300"
          >
            上一页
          </button>
          <span className="text-gray-600 text-sm">
            第 {currentIndex + 1} / {images.length} 页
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
