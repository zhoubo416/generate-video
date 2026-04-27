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
new → 阶段1: 文案 → 阶段2: 图片 → 阶段3: 音频 → 阶段4: 草稿 → done
```

每阶段完成后更新 project.status，支持断点续传：若服务重启，根据 status 定位未完成的阶段，已生成的素材不会丢失，未完成的段落按 `imagePath`/`audioPath` 是否为空判断。

### 阶段1：文案生成
- 调用豆包大模型，根据人名 + 用户补充说明生成结构化介绍文案
- system prompt：角色设定 + JSON 输出格式要求（固定，不随输入变化）
- user prompt：「请生成关于 {人名} 的介绍视频文案。补充要求：{补充说明}」（若补充说明为空，省略补充要求）
- 输出 ~10-15 个段落，每段 2-3 分钟内容
- 每段包含：标题、正文、charCount（用于估算配音时长：中文约 4 字/秒）、图片描述 prompt
- 前端以 Markdown 展示，可编辑后确认

### 阶段2：图片生成
- 根据每段的 imagePrompt 调用 Seedream 生成配图
- 每段生成 1 张对应图片
- 前端图片网格预览，可单独重新生成某张
- 每张图片生成成功后立即写入 images/ 目录，更新 script.json 中对应段的 imagePath
- 若部分图片生成失败，已成功的图片保留，只重试失败的

### 阶段3：音频生成
- 每段文案调用 Seed-TTS 生成配音，使用默认男声（可后续添加声音选择）
- 生成分段 MP3 文件，写入 audio/ 目录
- TTS 返回后读取音频文件获取实际时长（audioDuration），写入 script.json 对应段
- 前端音频播放列表预览，可单独重新生成某段
- audioDuration 是阶段4时间轴编排的关键输入

### 阶段4：草稿打包
- Node.js spawn Python 脚本，传入 script.json 路径、素材目录路径、输出目录路径
- Python 脚本生成剪映草稿，具体逻辑见下方「剪映草稿生成」
- 前端展示结果状态和草稿路径

## 数据模型

### 项目文件结构
```
data/projects/<project-id>/
  ├── project.json       # 项目元信息
  ├── script.json        # 文案（分段+素材映射）
  ├── images/            # 生成的图片素材
  ├── audio/             # 生成的配音素材
  └── draft/             # 输出的剪映草稿
```

### project.json
```json
{
  "id": "uuid",
  "name": "人物名",
  "status": "new | script | images | audio | draft | done",
  "supplementary": "用户补充说明（可选）",
  "createdAt": "ISO timestamp"
}
```

status 状态机：`new → script → images → audio → draft → done`
- `new`：项目已创建，尚未开始生成
- `script`：文案已生成确认
- `images`：图片已全部生成
- `audio`：音频已全部生成
- `draft`：剪映草稿已生成
- `done`：用户已获取最终输出（标记完成）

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

字段说明：
- `charCount`：字符数，后端从 content 实际计算（非 AI 估算），用于阶段3前预估总配音时长。中文朗读约 4 字/秒。
- `imagePath`/`audioPath`：空字符串表示未生成（初始值 `""`）。用于判断断点续传——已有值的段跳过生成。文件命名规则：`images/<index两位补零>_<sanitized_title>.png` 和 `audio/<index两位补零>_<sanitized_title>.mp3`
- `audioDuration`：初始值 `0`，TTS 生成后从 MP3 文件读取实际秒数写入。阶段4以此编排时间轴。

## Server Routes API

| Method | Path | 说明 |
|--------|------|------|
| `GET` | `/api/projects` | 获取所有项目列表 |
| `POST` | `/api/projects` | 创建新项目 { name, supplementary } |
| `GET` | `/api/projects/:id` | 获取项目详情（含 script.json） |
| `POST` | `/api/projects/:id/generate/script` | 阶段1：生成文案 |
| `PUT` | `/api/projects/:id/script` | 更新文案（用户编辑后） |
| `POST` | `/api/projects/:id/generate/images` | 阶段2：生成所有图片 |
| `POST` | `/api/projects/:id/generate/images/:segIndex` | 阶段2：重新生成单张图片 |
| `POST` | `/api/projects/:id/generate/audio` | 阶段3：生成所有音频 |
| `POST` | `/api/projects/:id/generate/audio/:segIndex` | 阶段3：重新生成单段音频 |
| `POST` | `/api/projects/:id/generate/draft` | 阶段4：生成剪映草稿 |
| `PUT` | `/api/projects/:id/status` | 更新项目状态（阶段确认） |

### 批量生成的进度协议

图片和音频批量生成（阶段2/3）使用 SSE（Server-Sent Events）推送进度：

- 请求：`POST /api/projects/:id/generate/images`，请求头 `Accept: text/event-stream`
- 响应：SSE 事件流
  - `event: progress` / `data: { "segIndex": 0, "status": "processing" }` — 开始处理某段
  - `event: progress` / `data: { "segIndex": 0, "status": "done" }` — 某段完成
  - `event: progress` / `data: { "segIndex": 0, "status": "error", "error": "..." }` — 某段失败
  - `event: complete` / `data: { "finished": true, "totalDone": 12, "totalFailed": 0 }` — 全部处理完毕
- 单段重新生成端点（`:segIndex`）返回简单 JSON：`{ success: true, segIndex: 0 }` 或 `{ success: false, error: "..." }`
- 前端实时展示每段处理状态（等待中 / 生成中 / 已完成 / 失败）
- 生成过程中同时更新 script.json 的 imagePath/audioPath，支持断点续传
- 若上一个阶段未完成（status 不匹配），直接调用生成 API 返回 400
- status 更新端点校验：仅允许按 `new → script → images → audio → draft → done` 顺序逐级前进，跳级返回 400

### 常规 API

所有非 SSE 的 API 返回 JSON：`{ success: boolean, data?: ..., error?: string }`

## 前端路由

| 路由 | 页面 |
|------|------|
| `/` | 项目列表页 |
| `/project/<id>` | 项目详情页（分阶段操作） |

### 项目列表页
- 已创建项目卡片列表（名称、状态、时间）
- 顶部「新建项目」按钮

### 项目详情页
- 左侧：5 个阶段面板标签（new/script/images/audio/draft，高亮当前阶段）
- 右侧：预览/编辑区
- 阶段操作按钮：「重新生成」「确认进入下一步」

### 新建项目
- 弹窗输入：人名（必填）+ 补充说明（选填，如「重点讲他的创业经历」）
- 提交后创建项目（status=new），跳转到项目详情页

## 火山引擎 API 集成

### 豆包文案生成
- 端点：`POST https://ark.cn-beijing.volces.com/api/v3/chat/completions`
- 模型：`doubao-seed-1.6`
- 认证：Bearer API Key（环境变量 `ARK_API_KEY`）
- system prompt 包含：人物介绍视频文案生成的角色设定、输出 JSON 格式要求
- user prompt：「请生成关于 {人名} 的介绍视频文案。补充要求：{补充说明}」

### 图片生成 (Seedream)
- 端点：`POST https://ark.cn-beijing.volces.com/api/v3/images/generations`
- 模型：`doubao-seedream-4-5-251128`
- 每张图按 1080p 生成

### 语音合成 (Seed-TTS)
- 端点：`POST https://openspeech.bytedance.com/api/v1/tts`
- 默认男声播报风格
- 输出 MP3 格式
- 所有火山引擎服务共用同一个 `ARK_API_KEY`

## 剪映草稿生成 (Python 子进程)

### CLI 契约
```
python scripts/generate_draft.py \
  --script <script.json路径> \
  --images <images目录路径> \
  --audio <audio目录路径> \
  --output <输出草稿目录路径>
```

- 退出码 0 = 成功，非 0 = 失败
- stdout 输出 JSON：`{ "success": true, "draftPath": "..." }` 或 `{ "success": false, "error": "..." }`
- stderr 输出调试日志
- 超时限制：60 秒

### 时间轴编排逻辑
1. 创建 3 条轨道：video（图片）、audio（配音）、text（字幕）
2. 遍历 script.json 的 segments：
   - 音频段：时长 = audioDuration，顺序排列
   - 图片段：时长 = 对应音频段时长，顺序排列
   - 字幕段：内容 = content 文本，时长 = 对应音频段时长，使用 `import_srt` 风格按时间排列
3. 字幕实现方式：将每段 content 文本按音频时长创建 Text_segment，通过 pyJianYingDraft 添加到 text 轨道，时长与对应音频段对齐

### 环境检查
- 启动时执行 `python -c "import pyJianYingDraft"` 验证环境
- 若不可用，前端展示配置提示

## 错误处理

### API 调用
- 火山引擎 API：单次失败重试 3 次（间隔 2s/4s/8s 指数退避），全失败后返回错误信息给前端
- 批量生成（图片/音频）：单段失败不影响其他段，已成功的保留。前端展示每段状态（生成中/成功/失败），失败段可单独重试

### Python 子进程
- 超时 60 秒自动 kill
- 非零退出码：读取 stderr 返回错误信息
- Python 环境缺失：首次启动检查，不可用时在阶段4展示明确的安装指引

### 文件系统
- `data/` 目录创建失败：启动时检查并尝试创建，失败则阻止启动

### 输入校验
- 人名为空：前端表单校验，阻止提交
- 项目不存在（访问不存在的 ID）：返回 404

## 非功能需求

- 个人使用，无需鉴权
- 本地部署，单用户
- 素材文件存储于本地文件系统
- API Key 通过 `.env` 文件配置
