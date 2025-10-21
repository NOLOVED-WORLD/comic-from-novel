const artStyles = [
    { id: 'manga-bw', name: '黑白漫画', emoji: '📖', description: '经典黑白漫画风格' },
    { id: 'manga-color', name: '彩色漫画', emoji: '🎨', description: '全彩漫画风格' },
    { id: 'manhua', name: '国漫风格', emoji: '🐉', description: '中国漫画风格' },
    { id: 'webtoon', name: '条漫风格', emoji: '📱', description: '适合移动端阅读' },
    { id: 'anime', name: '日漫风格', emoji: '🇯🇵', description: '日本动画风格' },
    { id: 'realistic', name: '写实风格', emoji: '📸', description: '照片级真实感' },
  ]
  
  const pageSizes = [
    { id: '1080X5400', name: '1080×5400', description: '标准竖版长图' },
    { id: '1080X7200', name: '1080×7200', description: '加长竖版' },
    { id: '1440X7200', name: '1440×7200', description: '高清竖版' },
  ]
  
  export default function StyleSelector({ 
    selectedStyle, 
    onStyleChange, 
    pageSize, 
    onPageSizeChange 
  }) {
    return (
      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-semibold mb-4">选择漫画风格</h3>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {artStyles.map((style) => (
              <button
                key={style.id}
                onClick={() => onStyleChange(style.id)}
                className={`p-4 rounded-xl border-2 text-left transition-all ${
                  selectedStyle === style.id
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="text-2xl mb-2">{style.emoji}</div>
                <div className="font-medium">{style.name}</div>
                <div className="text-xs text-gray-500 mt-1">{style.description}</div>
              </button>
            ))}
          </div>
        </div>
  
        <div>
          <h3 className="text-lg font-semibold mb-4">选择画面尺寸</h3>
          <div className="grid grid-cols-3 gap-3">
            {pageSizes.map((size) => (
              <button
                key={size.id}
                onClick={() => onPageSizeChange(size.id)}
                className={`p-3 rounded-lg border-2 text-center transition-all ${
                  pageSize === size.id
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="font-medium">{size.name}</div>
                <div className="text-xs text-gray-500 mt-1">{size.description}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }