'use client'

import { useState } from 'react'

const artStyles = [
  { id: 'manga-bw', name: '黑白漫画', emoji: '📖' },
  { id: 'manga-color', name: '彩色漫画', emoji: '🎨' },
  { id: 'manhua', name: '国漫风格', emoji: '🐉' },
  { id: 'webtoon', name: '条漫风格', emoji: '📱' },
  { id: 'anime', name: '日漫风格', emoji: '🇯🇵' },
  { id: 'realistic', name: '写实风格', emoji: '📸' },
]

const pageSizes = [
  { id: '1080X5400', name: '1080×5400' },
  { id: '1080X7200', name: '1080×7200' },
  { id: '1440X7200', name: '1440×7200' },
]

export default function ChatInput({ 
  novel, 
  setNovel, 
  onGenerate, 
  loading, 
  canSubmit,
  remainingChars,
  maxChars,
  selectedStyle,
  onStyleChange,
  pageSize,
  onPageSizeChange
}) {
  const [isFocused, setIsFocused] = useState(false)

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      onGenerate()
    }
  }

  const exampleNovels = [
    "在一个遥远的未来世界，人类已经掌握了星际旅行技术。年轻的探险家李雪站在飞船的观景窗前，望着窗外璀璨的星河，心中充满了对未知世界的向往。",
    "古老的寺庙隐藏在深山之中，青石板路上铺满了落叶。一位老僧缓缓走过，手中的佛珠随着步伐轻轻摆动，发出清脆的声响。",
    "赛博朋克都市的夜晚，霓虹灯光在雨中闪烁。黑客小林在拥挤的街道上快速穿行，她的机械义眼扫描着周围的环境，寻找着目标。"
  ]

  return (
    <div className="p-0">
      {/* 顶部选项栏 - 类似豆包样式 */}
      <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50 rounded-t-2xl">
        <div className="flex items-center space-x-6">
          {/* 参考图 */}
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-600">参考图</span>
            <div className="w-8 h-8 bg-gray-200 rounded flex items-center justify-center cursor-pointer hover:bg-gray-300 transition-colors">
              <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
            </div>
          </div>

          {/* 模型 */}
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-600">模型</span>
            <div className="px-3 py-1 bg-white border border-gray-300 rounded-lg text-sm">
              Seedream 4.0
            </div>
          </div>

          {/* 比例 */}
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-600">比例</span>
            <div className="relative">
              <select
                value={pageSize}
                onChange={(e) => onPageSizeChange(e.target.value)}
                className="appearance-none px-3 py-1 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:border-blue-500 pr-8"
              >
                {pageSizes.map((size) => (
                  <option key={size.id} value={size.id}>
                    {size.name}
                  </option>
                ))}
              </select>
              <div className="absolute right-2 top-1/2 transform -translate-y-1/2 pointer-events-none">
                <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
            </div>
          </div>

          {/* 风格 */}
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-600">风格</span>
            <div className="relative">
              <select
                value={selectedStyle}
                onChange={(e) => onStyleChange(e.target.value)}
                className="appearance-none px-3 py-1 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:border-blue-500 pr-8"
              >
                {artStyles.map((style) => (
                  <option key={style.id} value={style.id}>
                    {style.emoji} {style.name}
                  </option>
                ))}
              </select>
              <div className="absolute right-2 top-1/2 transform -translate-y-1/2 pointer-events-none">
                <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
            </div>
          </div>

          {/* 技能 */}
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-600">技能</span>
            <div className="px-3 py-1 bg-white border border-gray-300 rounded-lg text-sm">
              默认
            </div>
          </div>
        </div>

        {/* 模板 */}
        <div className="flex items-center space-x-2">
          <span className="text-sm text-gray-600">模板</span>
          <div className="w-8 h-8 bg-gray-200 rounded flex items-center justify-center cursor-pointer hover:bg-gray-300 transition-colors">
            <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </div>
        </div>
      </div>

      {/* 文本输入区域 */}
      <div className="p-4">
        <div className="relative">
          <textarea
            value={novel}
            onChange={(e) => setNovel(e.target.value)}
            onKeyPress={handleKeyPress}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            placeholder="请输入小说文本，AI将自动生成分镜和漫画画面..."
            className="w-full h-32 p-4 border border-gray-300 rounded-xl resize-none focus:border-blue-500 focus:outline-none transition-colors bg-white"
            disabled={loading}
            maxLength={maxChars}
          />
          
          <div className={`absolute bottom-3 right-3 text-xs px-2 py-1 rounded ${
            remainingChars < 100 ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-500'
          }`}>
            {remainingChars}/{maxChars}
          </div>
        </div>

        {/* 示例文本 */}
        <div className="mt-3">
          <p className="text-xs text-gray-500 mb-2">试试这些例子：</p>
          <div className="flex overflow-x-auto gap-2 pb-2">
            {exampleNovels.map((example, index) => (
              <button
                key={index}
                onClick={() => setNovel(example)}
                className="flex-shrink-0 text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-1.5 rounded-lg text-left transition-colors whitespace-nowrap"
                disabled={loading}
              >
                {example.substring(0, 30)}...
              </button>
            ))}
          </div>
        </div>

        {/* 生成按钮 */}
        <div className="flex justify-end mt-3">
          <button
            onClick={onGenerate}
            disabled={!canSubmit}
            className="bg-blue-500 hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed text-white px-6 py-2.5 rounded-lg font-medium transition-colors flex items-center gap-2"
          >
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                生成中...
              </>
            ) : (
              <>
                <span>生成漫画</span>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
                </svg>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}