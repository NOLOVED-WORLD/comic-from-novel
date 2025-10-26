import { useState } from "react"
import Image from 'next/image'
import LoadingMessage from './LoadingMessage'
import ComicReaderDrawer from './ComicReaderDrawer'

export default function AssistantMessage({ message, onUpdateMessage }) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [currentIndex, setCurrentIndex] = useState(0)

  if (message.loading) return <LoadingMessage />

  if (message.isError) {
    return (
      <div className="flex justify-start">
        <div className="max-w-[80%]">
          <div className="bg-red-50 border border-red-200 rounded-2xl rounded-bl-md px-4 py-3">
            <p className="text-red-700 whitespace-pre-wrap">{message.content}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex justify-start">
      <div className="max-w-[80%]">
        <div className="bg-gray-100 rounded-2xl rounded-bl-md px-4 py-3">
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 bg-purple-500 rounded-full flex items-center justify-center shrink-0 mt-0.5">
              <span className="text-white text-xs">AI</span>
            </div>
            <div className="flex-1">
              <p className="text-gray-700 whitespace-pre-wrap mb-3">{message.content}</p>
              
              {message.images?.length > 0 && (
                <div className="flex flex-wrap gap-3 mt-3 items-start">
                  {message.images.map((image, index) => {
                    const file = image?.files?.[0]
                    const raw = file?.path || (typeof image === 'string' ? image : '')
                    const base = /^https?:\/\//i.test(raw)
                      ? raw
                      : `/${raw.replace(/^\/+/, '').replace(/^public\//, '')}`
                    const version = file?.meta?.seed ?? file?.meta?.updatedAt ?? ''
                    const src = version ? base + (base.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(version) : base

                    return (
                      <div
                        key={index}
                        className="w-1/2 sm:w-40 md:w-44 bg-white rounded-lg overflow-hidden shadow-sm hover:shadow-md transition-transform transform hover:-translate-y-0.5 cursor-pointer"
                        onClick={() => {
                          setCurrentIndex(index)
                          setDrawerOpen(true)
                        }}
                      >
                        <div className="relative w-44 h-32 bg-gray-100">
                          {/* 小卡片：固定尺寸并使用 object-cover 裁剪，保留 cache-bust 的 src */}
                          <Image
                            src={src}
                            alt={`生成画面 ${index + 1}`}
                            fill
                            sizes="176px"
                            className="object-cover"
                            unoptimized
                          />
                        </div>
                        <div className="p-2 bg-gray-50 text-xs text-gray-600 flex justify-between items-center">
                          <span>第 {index + 1} 页</span>
                          <span className="text-gray-400">{message.style}</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 抽屉漫画阅读器 */}
        {drawerOpen && (
          <ComicReaderDrawer
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            images={message.images}
            currentIndex={currentIndex}
            setCurrentIndex={setCurrentIndex}
            sessionId={message.sessionId}
            messageId={message.id}
            onSave={(pageArtifact, page, pageIndex) => {
              // Update the message images locally in the conversation
              try {
                const updated = Array.isArray(message.images) ? [...message.images] : []
                updated[pageIndex] = pageArtifact
                onUpdateMessage?.(message.id, { images: updated })
              } catch (e) {
                console.error('保存页面失败', e)
              }
            }}
          />
        )}
      </div>
    </div>
  )
}
