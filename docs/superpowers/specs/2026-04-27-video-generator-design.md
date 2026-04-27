# 人物介绍视频生成器 — 设计文档

## 概述

用户输入人名，自动生成约30分钟的人物介绍视频。流程：文案生成 → 图片生成 → 音频生成 → 剪映草稿输出。

## 技术栈

- **前端**：Vue 3 Composition API + Nuxt 3 + Pinia
- **后端**：Nuxt Server Routes
- **AI 服务**：火山引擎（豆包 Seed 文案、Seedream 图片、Seed-TTS 音频），OpenAI 兼容 REST API
- **剪映集成**：Python 子进程调用 pyJianYingDraft 库生成草稿
- **存储**：本地文件系统 + JSON 文件，无需数据库

## 架构

```
Nuxt App
  ├── 前端页面 (Vue 组件 + Pinia)
  └── Server Routes
        ├── 火山引擎 API (HTTP)
        └── Python 子进程 → pyJianYingDraft → 剪映草稿
```

## 生成管线

4 个阶段，每阶段完成后用户确认再进入下一阶段：

```
阶段1: 文案生成 → 阶段2: 图片生成 → 阶段3: 音频生成 → 阶段4: 草稿打包
```

### 阶段1：文案生成
- 调用豆包大模型，根据人名生成结构化的介绍文案
- 输出 ~10-15 个段落，每段 2-3 分钟内容
- 每段包含：标题、正文、预估字数、图片描述 prompt
- 前端以 Markdown 展示，可编辑

### 阶段2：图片生成
- 根据每段的图片 prompt 调用 Seedream 生成配图
- 每段生成 1 张对应图片
- 前端图片网格预览，可单独重新生成

### 阶段3：音频生成
- 每段文案调用 Seed-TTS 生成配音朗读
- 生成分段 MP3 文件
- 前端音频播放列表预览

### 阶段4：草稿打包
- Node.js spawn Python 脚本
- Python 脚本读取 script.json + 素材文件，调用 pyJianYingDraft
- 编排时间轴：音频片段对齐 + 图片片段对齐 + 字幕生成
- 输出剪映草稿目录（draft_content.json + materials/）

## 数据模型

### 项目文件结构
```
/data/projects/<project-id>/
  ├── project.json       # 项目元信息
  ├── script.json        # 文案（分段+字幕时间轴）
  ├── images/            # 生成的图片素材
  ├── audio/             # 生成的配音素材
  └── draft/             # 输出的剪映草稿
```

### project.json
```json
{
  "id": "uuid",
  "name": "人物名",
  "status": "script | images | audio | draft | done",
  "createdAt": "ISO timestamp"
}
```

### script.json
```json
{
  "personName": "人物名",
  "segments": [
    {
      "index": 0,
      "title": "段落标题",
      "content": "段落正文...",
      "charCount": 500,
      "imagePrompt": "图片生成 prompt",
      "imagePath": "images/01_title.png",
      "audioPath": "audio/01_title.mp3",
      "audioDuration": 120.5
    }
  ]
}
```

## 前端路由

| 路由 | 页面 |
|------|------|
| `/` | 项目列表页 |
| `/project/<id>` | 项目详情页（分阶段操作） |

### 项目列表页
- 已创建项目卡片列表（名称、状态、时间）
- 顶部「新建项目」按钮

### 项目详情页
- 左侧：4 阶段面板标签（高亮当前阶段）
- 右侧：预览/编辑区
- 阶段操作按钮：「确认进入下一步」「重新生成」

### 新建项目
- 弹窗输入：人名 + 可选补充说明
- 提交后自动进入阶段1

## 火山引擎 API 集成

### 豆包文案生成
- 端点：`POST https://ark.cn-beijing.volces.com/api/v3/chat/completions`
- 模型：`doubao-seed-1.6`
- 认证：Bearer API Key

### 图片生成 (Seedream)
- 端点：`POST https://ark.cn-beijing.volces.com/api/v3/images/generations`
- 模型：`doubao-seedream-4-5-251128`

### 语音合成 (Seed-TTS)
- 端点：`POST https://openspeech.bytedance.com/api/v1/tts`
- 模型：`doubao-tts`

## 剪映草稿生成

- 通过 `child_process.spawn` 调用 Python 脚本
- Python 依赖：`pyJianYingDraft`
- 脚本输入：`script.json` 路径 + 素材目录路径
- 脚本输出：剪映草稿目录
- 时间轴编排逻辑：图片段 = 对应音频段时长，字幕与音频时间对齐

## 错误处理

- 火山引擎 API 调用失败：重试 3 次，失败后展示错误信息
- Python 环境检查：启动时验证 Python + pyJianYingDraft 可用
- 文件系统：确保 `data/` 目录可读写

## 非功能需求

- 个人使用，无需鉴权
- 本地部署，单用户
- 素材文件存储于本地文件系统
