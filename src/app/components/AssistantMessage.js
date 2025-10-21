import LoadingMessage from './LoadingMessage'

export default function AssistantMessage({ message }) {
  if (message.loading) {
    return <LoadingMessage />
  }

  if (message.isError) {
    return (
      <div className="flex justify-start">
        <div className="max-w-[80%]">
          <div className="bg-red-50 border border-red-200 rounded-2xl rounded-bl-md px-4 py-3">
            <div className="flex items-start gap-2">
              <div className="w-6 h-6 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                <span className="text-red-500 text-sm">!</span>
              </div>
              <p className="text-red-700 whitespace-pre-wrap">{message.content}</p>
            </div>
          </div>
          <div className="text-xs text-gray-500 mt-1">
            {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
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
              
              {message.images && message.images.length > 0 && (
                <div className="space-y-4 mt-3">
                  {message.images.map((imageUrl, index) => (
                    <div key={index} className="border rounded-lg overflow-hidden bg-white">
                      <img
                        src={imageUrl}
                        alt={`生成画面 ${index + 1}`}
                        className="w-full h-auto"
                      />
                      <div className="p-2 bg-gray-50 text-xs text-gray-600 flex justify-between">
                        <span>第 {index + 1} 页</span>
                        <span>{message.style} • {message.pageSize}</span>
                      </div>
                    </div>
                  ))}
                  
                  <div className="flex gap-2">
                    <button className="flex-1 bg-blue-500 text-white py-2 rounded-lg hover:bg-blue-600 transition-colors text-sm">
                      下载全部
                    </button>
                    <button className="flex-1 border border-gray-300 text-gray-700 py-2 rounded-lg hover:bg-gray-50 transition-colors text-sm">
                      分享作品
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="text-xs text-gray-500 mt-1">
          {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </div>
      </div>
    </div>
  )
}