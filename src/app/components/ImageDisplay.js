export default function ImageDisplay({ 
    out, 
    loading, 
    loadingPlaceholderCount, 
    pageArtifacts 
  }) {
    if (loading) {
      return (
        <div className="bg-white rounded-2xl p-6 artistic-shadow">
          <h3 className="text-lg font-semibold mb-4">即将生成 {loadingPlaceholderCount} 张图片</h3>
          <div className="space-y-4">
            {Array.from({ length: loadingPlaceholderCount }).map((_, index) => (
              <div key={index} className="aspect-[9/16] bg-gray-200 rounded-lg animate-pulse flex items-center justify-center">
                <div className="text-gray-500">加载中...</div>
              </div>
            ))}
          </div>
        </div>
      )
    }
  
    if (!out || pageArtifacts.length === 0) {
      return (
        <div className="bg-white rounded-2xl p-8 artistic-shadow h-96 flex items-center justify-center">
          <div className="text-center text-gray-500">
            <div className="text-6xl mb-4">🎨</div>
            <p>输入小说文本开始创作</p>
            <p className="text-sm mt-2">AI 将根据文本自动生成分镜和漫画</p>
          </div>
        </div>
      )
    }
  
    return (
      <div className="bg-white rounded-2xl p-6 artistic-shadow">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold">
            生成结果 ({pageArtifacts.length} 张)
          </h3>
          <div className="text-sm text-gray-500">
            {out.panels} 个分镜 • {out.pageSize}
          </div>
        </div>
        
        <div className="space-y-4 max-h-[600px] overflow-y-auto">
          {pageArtifacts.map((imageUrl, index) => (
            <div key={index} className="border rounded-lg overflow-hidden">
              <img
                src={imageUrl}
                alt={`生成画面 ${index + 1}`}
                className="w-full h-auto"
              />
              <div className="p-3 bg-gray-50 text-sm text-gray-600">
                第 {index + 1} 页
              </div>
            </div>
          ))}
        </div>
        
        <div className="flex gap-2 pt-4 mt-4 border-t">
          <button className="flex-1 bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 transition-colors">
            下载全部
          </button>
          <button className="flex-1 border border-gray-300 text-gray-700 py-2 rounded-lg hover:bg-gray-50 transition-colors">
            分享作品
          </button>
        </div>
      </div>
    )
  }