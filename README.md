# AI 漫画生成助手

本项目是一个基于 Next.js 的全栈应用，输入小说片段即可自动生成分镜脚本与漫画长图。前端提供对话式体验与图片预览，后端串联记忆抽取、分镜生成与豆包绘图流水线，实现小说到漫画的一键转换。项目架构详见[《工程架构设计》](docs/工程架构设计.md)。

## 快速开始

### 运行前提

- Node.js 18 及以上版本（Next.js 15 需要此运行时）。
- 安装 `npm`（推荐使用项目自带的 `package-lock.json`，保持依赖一致）。
- 可访问外部网络以调用豆包绘图 API 以及 DeepSeek/OpenAI LLM。

### 配置环境变量

在项目根目录创建 `.env.local`，根据实际情况填入以下变量：

| 变量名 | 是否必填 | 说明 |
| --- | --- | --- |
| `DOUBAO_API_KEY` | ✅ | 豆包 Seedream 绘图密钥，图片生成阶段必需。|
| `DOUBAO_BASE_URL` | ⛔️（可选） | 豆包 API 自定义地址，默认 `https://ark.cn-beijing.volces.com/api/v3`。|
| `DOUBAO_IMAGE_MODEL` | ⛔️ | 绘图模型，默认 `doubao-seedream-4-0-250828`。|
| `DOUBAO_IMAGE_SIZE` | ⛔️ | 默认输出尺寸，形如 `1080x5400`。|
| `DEEPSEEK_API_KEY` | ⛔️（推荐） | DeepSeek LLM 密钥，分镜与记忆模块默认使用。|
| `DEEPSEEK_BASE_URL` | ⛔️ | DeepSeek API 地址，默认官方接口。|
| `DEEPSEEK_MODEL` | ⛔️ | DeepSeek 模型名，默认 `deepseek-reasoner`。|
| `OPENAI_API_KEY` | ⛔️ | 若切换到 OpenAI 提供分镜/记忆，可配置此密钥。|
| `OPENAI_BASE_URL` | ⛔️ | OpenAI 兼容接口地址。|
| `OPENAI_MODEL` | ⛔️ | OpenAI 模型名，默认 `gpt-4o-mini`。|
| `STORYBOARD_LLM_PROVIDER` | ⛔️ | 分镜 LLM 提供商（`deepseek`/`openai`），默认 `deepseek`。|
| `STORYBOARD_LLM_MODEL` | ⛔️ | 指定分镜模型，未配置时取对应提供商默认。|
| `MEMORY_LLM_PROVIDER` | ⛔️ | 记忆抽取 LLM 提供商，默认与分镜一致。|
| `MEMORY_LLM_MODEL` | ⛔️ | 记忆抽取模型，默认取提供商默认模型。|
| `LOG_LEVEL` | ⛔️ | Pino 日志等级，例如 `info`/`debug`。|

> ✅ `DOUBAO_API_KEY` 为唯一强制项；其余变量如不设置，将回退到 `src/server/config/env.js` 中的默认值。

### 安装依赖并启动

```bash
# 安装依赖
npm install

# 启动开发服务器（默认 http://localhost:3000）
npm run dev
```

首次启动后，访问浏览器中的 `http://localhost:3000`，即可看到 AI 漫画生成界面。输入小说片段、选择风格与尺寸并点击「生成漫画」，即可触发后端流水线。生成结果将以对话形式显示，并支持在右侧抽屉查看长图与重新生成单页。

### 常用脚本

```bash
# 代码规范检查
npm run lint

# 单元 / 集成测试（默认跳过耗时流水线）
npm run test

# 触发包含豆包绘图的流水线阶段化测试（需要有效的密钥和网络）
npm run test:pipeline:stages

# 触发完整流水线长链路测试（耗时更长）
npm run test:pipeline:full

# 生产构建与运行
npm run build
npm run start
```

> 若需执行流水线相关测试，请确认 `.env.local` 中的豆包与 LLM 配置齐全，并提供测试所需小说文本（默认使用仓库中的《诛仙》片段）。

## 项目结构概览

- `src/app`：Next.js App Router 页面与前端组件，包含对话界面、漫画阅读抽屉等交互。 
- `src/app/api`：Next.js Route Handlers，负责承接前端请求并触发后端流水线或单页重生成。 
- `src/server`：后端核心逻辑，包括记忆系统、分镜生成、豆包绘图调度、流水线 orchestrator 等模块。 
- `public/comics`：运行后生成的会话目录，存放图片、`storyboard.json`、`manifest.json` 以及会话记忆。 
- `诛仙.txt`：示例小说文本，可用于调试或测试。

更多模块细节、数据流与角色分工请参考[《工程架构设计》](docs/工程架构设计.md)。

