'use client'

import { useState, useRef, useEffect } from 'react'
import Header from './components/Header'
import ChatInput from './components/ChatInput'
import MessageList from './components/MessageList'

export default function Home() {
  const [novel, setNovel] = useState("");
  const [loading, setLoading] = useState(false);
  const [pageStyle, setPageStyle] = useState("manga-bw");
  const [pageSize, setPageSize] = useState("1080X5400");
  const [messages, setMessages] = useState([]);
  const [sessionId, setSessionId] = useState(null); 
  const messagesEndRef = useRef(null);

  const maxChars = 10000;
  const novelLength = novel.length;
  const remainingChars = Math.max(maxChars - novelLength, 0);

  const canSubmit = !loading && novel.trim().length > 0;

  // 自动滚动到最新消息
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function onGen() {
    if (!canSubmit) return;

    // 添加用户消息
    const userMessage = {
      id: Date.now(),
      type: 'user',
      content: novel,
      timestamp: new Date(),
    };
    
    setMessages(prev => [...prev, userMessage]);
    setLoading(true);

    // 添加AI加载消息
    const loadingMessage = {
      id: Date.now() + 1,
      type: 'assistant',
      content: '',
      loading: true,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, loadingMessage]);

    try {
      const res = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          novel,
          pageStyle,
          pageSize,
          sessionId: sessionId || undefined, // 若已有则携带，否则后端创建新会话
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "failed");

      // ✅ 保存新的 sessionId，用于下一轮生成
      if (data.sessionId) {
        setSessionId(data.sessionId);
      }

      // 替换加载消息为实际结果
      setMessages(prev => {
        const newMessages = [...prev];
        const loadingIndex = newMessages.findIndex(msg => msg.loading);
        if (loadingIndex !== -1) {
          newMessages[loadingIndex] = {
            id: newMessages[loadingIndex].id,
            type: 'assistant',
            content: `生成完成！共 ${data.pages} 张竖版长图（含 ${data.panels} 个分镜），绘制分辨率 ${data.pageSize || pageSize}。`,
            images: data.pageArtifacts || [],
            style: pageStyle,
            pageSize: pageSize,
            sessionId: data.sessionId,
            timestamp: new Date(),
          };
        }
        return newMessages;
      });

      // 清空输入框
      setNovel("");
    } catch (e) {
      // 替换加载消息为错误消息
      setMessages(prev => {
        const newMessages = [...prev];
        const loadingIndex = newMessages.findIndex(msg => msg.loading);
        if (loadingIndex !== -1) {
          newMessages[loadingIndex] = {
            id: newMessages[loadingIndex].id,
            type: 'assistant',
            content: `生成失败：${String(e.message || e)}`,
            isError: true,
            timestamp: new Date(),
          };
        }
        return newMessages;
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br">
      <div className="ai-app transition-all duration-300">
        <Header />

        <main className="container mx-auto px-4 py-4 h-[calc(100vh-80px)]">
          <div className="max-w-4xl mx-auto h-full flex flex-col">
          {/* 聊天消息区域 */}
          <div className="flex-1 mb-4 rounded-2xl pt-14 pb-68 ">
            {messages.length === 0 ? (
              <div className="h-full flex items-center justify-center">
                <div className="text-center p-8">
                  <div className="w-20 h-20 bg-gradient-to-br from-blue-100 to-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <span className="text-2xl">🎨</span>
                  </div>
                  <h2 className="text-2xl font-bold text-gray-800 mb-2">AI 漫画生成助手</h2>
                  <p className="text-gray-600 max-w-md">
                    输入小说文本，选择风格和尺寸，AI将为你自动生成分镜和漫画画面
                  </p>
                </div>
              </div>
            ) : (
              <MessageList messages={messages} onUpdateMessage={(id, patch) => setMessages(prev => prev.map(m => m.id === id ? { ...m, ...patch } : m))} />
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* 固定底部输入区域 */}
          <div className="fixed left-0 bottom-0 flex justify-center z-40 pointer-events-none fixed-app-bottom">
            <div className="w-full max-w-4xl px-4 pointer-events-auto">
              <div className="bg-white rounded-2xl shadow-lg p-4 border border-gray-100">
                <ChatInput
                  novel={novel}
                  setNovel={setNovel}
                  onGenerate={onGen}
                  loading={loading}
                  canSubmit={canSubmit}
                  remainingChars={remainingChars}
                  maxChars={maxChars}
                  selectedStyle={pageStyle}
                  onStyleChange={setPageStyle}
                  pageSize={pageSize}
                  onPageSizeChange={setPageSize}
                />
              </div>
            </div>
          </div>
          </div>
        </main>
      </div>
    </div>
  )
}
