# 人物介绍视频生成器

输入人名，自动生成约30分钟的人物介绍视频。经过文案生成 → 图片生成 → 音频生成 → 剪映草稿输出四个阶段。

## 技术栈

- **前端**：Nuxt 4 + Vue 3 Composition API + Pinia + Tailwind CSS
- **后端**：Nuxt Server Routes
- **AI 服务**：火山引擎（豆包文案 + Seedream 图片 + Seed-TTS 音频）
- **剪映集成**：Python 子进程 + pyJianYingDraft 生成草稿
- **存储**：本地文件系统，无需数据库

## 快速开始

### 前置要求

- Node.js 18+
- Python 3.8+

### 安装

```bash
npm install
pip3 install pyJianYingDraft
```

### 配置

编辑 `.env` 文件，设置火山引擎 API Key：

```
ARK_API_KEY=your_api_key_here
```

### 启动

```bash
npx nuxi dev
```

打开 http://localhost:3000

## 使用流程

1. **新建项目** — 输入人物名称和补充说明（选填）
2. **文案生成** — 豆包大模型生成 10-15 段结构化介绍文案，可在线编辑
3. **图片生成** — Seedream 根据每段描述生成配图，支持单独重新生成
4. **音频生成** — Seed-TTS 朗读配音，生成分段 MP3，支持在线预览
5. **草稿打包** — 调用 Python 脚本生成剪映草稿文件
6. 在剪映中打开草稿，检查并导出最终视频

## 项目结构

```
├── app/                         # Nuxt 4 前端
│   ├── pages/                   # 页面
│   │   ├── index.vue            #   项目列表
│   │   └── project/[id].vue     #   项目详情（分阶段操作）
│   ├── components/
│   │   ├── NewProjectModal.vue  #   新建项目弹窗
│   │   ├── StageTabs.vue        #   阶段导航标签
│   │   └── stages/              #   各阶段组件
│   ├── stores/project.ts        # Pinia 状态管理
│   └── utils/api.ts             # 前端 API 客户端（含 SSE）
├── server/
│   ├── api/projects/            # REST API 路由
│   └── utils/                   # 服务端工具
│       ├── projectStore.ts      #   文件系统持久化
│       ├── volcengine.ts        #   火山引擎 API 客户端
│       ├── sse.ts               #   SSE 流工具
│       └── draftGenerator.ts    #   Python 子进程管理
├── scripts/
│   └── generate_draft.py        # 剪映草稿生成脚本
└── data/projects/               # 项目数据（运行时）
```

## API 端点

| Method | Path | 说明 |
|--------|------|------|
| GET | `/api/projects` | 项目列表 |
| POST | `/api/projects` | 创建项目 |
| GET | `/api/projects/:id` | 项目详情 |
| PUT | `/api/projects/:id/script` | 更新文案 |
| PUT | `/api/projects/:id/status` | 更新状态 |
| POST | `/api/projects/:id/generate/script` | 生成文案 |
| POST | `/api/projects/:id/generate/images` | 批量生成图片（SSE） |
| POST | `/api/projects/:id/generate/audio` | 批量生成音频（SSE） |
| POST | `/api/projects/:id/generate/draft` | 生成剪映草稿 |
