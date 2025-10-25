import { useState } from "react"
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
            <div className="w-6 h-6 bg-purple-500 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
              <span className="text-white text-xs">AI</span>
            </div>
            <div className="flex-1">
              <p className="text-gray-700 whitespace-pre-wrap mb-3">{message.content}</p>
              
              {message.images?.length > 0 && (
                <div className="space-y-4 mt-3">
                  {message.images.map((image, index) => {
                    const raw = image?.files?.[0]?.path || (typeof image === 'string' ? image : '')
                    const src = /^https?:\/\//i.test(raw)
                      ? raw
                      : `/${raw.replace(/^\/+/, '').replace(/^public\//, '')}`

                    return (
                      <div
                      key={index}
                      className="border rounded-lg overflow-hidden bg-white cursor-pointer hover:shadow-lg transition"
                      onClick={() => {
                        setCurrentIndex(index)
                        setDrawerOpen(true)
                      }}
                    >
                      <img
                        // `src` is either a full URL or a path under `/` (served from `public/`)
                        src={src}
                        alt={`生成画面 ${index + 1}`}
                        className="w-full h-auto"
                      />
                      <div className="p-2 bg-gray-50 text-xs text-gray-600 flex justify-between">
                        <span>第 {index + 1} 页</span>
                        <span>{message.style} • {message.pageSize}</span>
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
