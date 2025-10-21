export default function LoadingAnimation({ status }) {
    return (
      <div className="bg-white rounded-2xl p-6 artistic-shadow">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-4"></div>
          <p className="text-gray-700 font-medium">AI 正在创作中...</p>
          <p className="text-sm text-gray-500 mt-2">{status || "这通常需要 10-30 秒"}</p>
          
          <div className="mt-4 space-y-2">
            <div className="h-4 bg-gray-200 rounded animate-pulse"></div>
            <div className="h-4 bg-gray-200 rounded animate-pulse w-3/4 mx-auto"></div>
            <div className="h-4 bg-gray-200 rounded animate-pulse w-1/2 mx-auto"></div>
          </div>
          
          <div className="mt-6 p-4 bg-blue-50 rounded-lg">
            <p className="text-sm text-blue-700">
              💡 提示：AI 正在分析文本、规划分镜并绘制画面，请耐心等待...
            </p>
          </div>
        </div>
      </div>
    )
  }