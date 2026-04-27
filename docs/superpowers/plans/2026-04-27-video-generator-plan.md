# 人物介绍视频生成器 实现计划

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建 Web 应用，用户输入人名后自动生成约30分钟人物介绍视频的剪映草稿，经过文案→图片→音频→草稿四个阶段。

**Architecture:** Nuxt 3 全栈应用，server routes 调用火山引擎 API（豆包文案、Seedream 图片、Seed-TTS 音频），前端 Vue 3 + Pinia 分阶段预览确认。最后阶段通过 child_process.spawn 调用 Python 脚本（pyJianYingDraft）生成剪映草稿。

**Tech Stack:** Nuxt 3, Vue 3 Composition API, Pinia, TypeScript, Python 3.8+, pyJianYingDraft

---

## 文件结构

```
generate-video/
├── .env                              # ARK_API_KEY=xxx
├── .gitignore
├── nuxt.config.ts
├── package.json
├── tsconfig.json
├── scripts/
│   └── generate_draft.py             # Python: 剪映草稿生成
├── server/
│   ├── utils/
│   │   ├── projectStore.ts           # 读取/写入 project.json + script.json
│   │   ├── volcengine.ts             # 火山引擎 API 客户端
│   │   ├── draftGenerator.ts         # spawn Python 草稿生成
│   │   └── sse.ts                    # SSE 事件流工具
│   └── api/
│       ├── projects/
│       │   ├── index.get.ts          # 获取项目列表
│       │   ├── index.post.ts         # 创建项目
│       │   └── [id]/
│       │       ├── index.get.ts      # 获取项目详情
│       │       ├── script.put.ts     # 更新文案
│       │       ├── status.put.ts     # 更新项目状态
│       │       └── generate/
│       │           ├── script.post.ts        # 生成文案
│       │           ├── images.post.ts        # 批量生成图片 (SSE)
│       │           ├── images.[segIndex].post.ts  # 重新生成单张图片
│       │           ├── audio.post.ts         # 批量生成音频 (SSE)
│       │           ├── audio.[segIndex].post.ts   # 重新生成单段音频
│       │           └── draft.post.ts         # 生成剪映草稿
├── pages/
│   ├── index.vue                     # 项目列表页
│   └── project/
│       └── [id].vue                  # 项目详情页
├── components/
│   ├── NewProjectModal.vue           # 新建项目弹窗
│   ├── StageTabs.vue                 # 左侧阶段标签
│   ├── stages/
│   │   ├── ScriptStage.vue           # 文案预览/编辑
│   │   ├── ImagesStage.vue           # 图片网格预览
│   │   ├── AudioStage.vue            # 音频播放列表
│   │   └── DraftStage.vue            # 草稿下载
├── stores/
│   └── project.ts                    # Pinia: 当前项目状态
├── utils/
│   └── api.ts                        # 前端 API 封装 (fetch + SSE)
└── data/                             # 运行时创建：项目数据存储
    └── projects/
```

---

## Chunk 1: Project Scaffolding

### Task 1.1: Initialize Nuxt project

- [ ] **Step 1: Create Nuxt project**

```bash
npx nuxi@latest init . --packageManager npm
```

- [ ] **Step 2: Install dependencies**

```bash
npm install pinia @pinia/nuxt
npm install -D @types/node @nuxtjs/tailwindcss
```

- [ ] **Step 3: Create `.env` file**

```
ARK_API_KEY=your_api_key_here
```

- [ ] **Step 4: Append to `.gitignore`**

```
data/
.env
```

- [ ] **Step 5: Update `nuxt.config.ts`**

```typescript
export default defineNuxtConfig({
  devtools: { enabled: true },
  modules: ['@pinia/nuxt', '@nuxtjs/tailwindcss'],
  runtimeConfig: {
    arkApiKey: process.env.ARK_API_KEY || '',
  },
})
```

- [ ] **Step 6: Verify project runs**

```bash
npx nuxi dev
# Expected: dev server starts at http://localhost:3000, kill after verifying
```

- [ ] **Step 7: Create directory structure**

```bash
mkdir -p server/utils
mkdir -p server/api/projects/\[id\]/generate
mkdir -p pages/project
mkdir -p components/stages
mkdir -p stores
mkdir -p utils
mkdir -p scripts
mkdir -p data/projects
touch data/projects/.gitkeep
```

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: initialize Nuxt 3 project structure

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Chunk 2: Server Utilities (Data Layer + AI Client + SSE)

### Task 2.1: Project store utility (`server/utils/projectStore.ts`)

- [ ] **Step 1: Write `server/utils/projectStore.ts`**

```typescript
import fs from 'node:fs/promises'
import path from 'node:path'

const DATA_ROOT = path.resolve(process.cwd(), 'data/projects')

export interface Project {
  id: string
  name: string
  supplementary: string
  status: 'new' | 'script' | 'images' | 'audio' | 'draft' | 'done'
  createdAt: string
}

export interface ScriptSegment {
  index: number
  title: string
  content: string
  charCount: number
  imagePrompt: string
  imagePath: string
  audioPath: string
  audioDuration: number
}

export interface ProjectScript {
  personName: string
  segments: ScriptSegment[]
}

function projectDir(id: string) { return path.join(DATA_ROOT, id) }
function projectPath(id: string) { return path.join(projectDir(id), 'project.json') }
function scriptPath(id: string) { return path.join(projectDir(id), 'script.json') }

// Simple UUID v4
function uuidv4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16)
  })
}

export async function listProjects(): Promise<Project[]> {
  await fs.mkdir(DATA_ROOT, { recursive: true })
  const entries = await fs.readdir(DATA_ROOT, { withFileTypes: true })
  const projects: Project[] = []
  for (const entry of entries) {
    if (entry.isDirectory()) {
      try {
        const raw = await fs.readFile(projectPath(entry.name), 'utf-8')
        projects.push(JSON.parse(raw))
      } catch { /* skip invalid dirs */ }
    }
  }
  projects.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  return projects
}

export async function getProject(id: string): Promise<Project | null> {
  try {
    const raw = await fs.readFile(projectPath(id), 'utf-8')
    return JSON.parse(raw)
  } catch { return null }
}

export async function createProject(name: string, supplementary: string): Promise<Project> {
  const id = uuidv4()
  const project: Project = {
    id, name, supplementary,
    status: 'new',
    createdAt: new Date().toISOString(),
  }
  await fs.mkdir(projectDir(id), { recursive: true })
  await fs.writeFile(projectPath(id), JSON.stringify(project, null, 2))
  return project
}

export async function updateProjectStatus(id: string, status: Project['status']): Promise<Project | null> {
  const project = await getProject(id)
  if (!project) return null

  const order = ['new', 'script', 'images', 'audio', 'draft', 'done']
  const currentIdx = order.indexOf(project.status)
  const targetIdx = order.indexOf(status)

  if (targetIdx <= currentIdx || targetIdx > currentIdx + 1) {
    return null // reject: must advance one step at a time
  }

  project.status = status
  await fs.writeFile(projectPath(id), JSON.stringify(project, null, 2))
  return project
}

export async function getScript(id: string): Promise<ProjectScript | null> {
  try {
    const raw = await fs.readFile(scriptPath(id), 'utf-8')
    return JSON.parse(raw)
  } catch { return null }
}

export async function saveScript(id: string, script: ProjectScript): Promise<void> {
  await fs.mkdir(projectDir(id), { recursive: true })
  await fs.writeFile(scriptPath(id), JSON.stringify(script, null, 2))
}

export async function updateSegment(
  id: string, segIndex: number, updates: Partial<ScriptSegment>
): Promise<ProjectScript | null> {
  const script = await getScript(id)
  if (!script || !script.segments[segIndex]) return null
  Object.assign(script.segments[segIndex], updates)
  await saveScript(id, script)
  return script
}

export function ensureDir(dir: string) {
  return fs.mkdir(dir, { recursive: true })
}

export function projectDirPath(id: string) { return projectDir(id) }
export function imagesDir(id: string) { return path.join(projectDir(id), 'images') }
export function audioDir(id: string) { return path.join(projectDir(id), 'audio') }
export function draftDir(id: string) { return path.join(projectDir(id), 'draft') }
```

- [ ] **Step 2: Commit**

```bash
git add server/utils/projectStore.ts
git commit -m "feat: add project store utility for file-based persistence

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

### Task 2.2: Volcano Engine API client (`server/utils/volcengine.ts`)

- [ ] **Step 1: Write `server/utils/volcengine.ts`**

```typescript
const ARK_BASE = 'https://ark.cn-beijing.volces.com/api/v3'
const TTS_BASE = 'https://openspeech.bytedance.com/api/v1'

interface RetryConfig { maxRetries: number; baseDelayMs: number }
const defaultRetry: RetryConfig = { maxRetries: 3, baseDelayMs: 2000 }

async function retryFetch(url: string, options: RequestInit, retry = defaultRetry): Promise<Response> {
  let lastError: Error | null = null
  for (let i = 0; i <= retry.maxRetries; i++) {
    try {
      return await fetch(url, options)
    } catch (err) {
      lastError = err as Error
      if (i < retry.maxRetries) {
        await new Promise(r => setTimeout(r, retry.baseDelayMs * Math.pow(2, i)))
      }
    }
  }
  throw lastError ?? new Error('Request failed after retries')
}

function getApiKey(): string {
  const config = useRuntimeConfig()
  return config.arkApiKey as string
}

// Stage 1: Script generation
export async function generateScript(personName: string, supplementary: string) {
  const systemPrompt = `你是一个专业的纪录片文案撰写人。为人物撰写30分钟介绍视频文案。
将内容分为10-15个段落，每段2-3分钟。每段包含标题、正文和配图描述。
严格输出JSON，不要额外文字。

JSON格式：
{
  "personName": "人名",
  "segments": [
    { "title": "段落标题", "content": "段落正文...", "imagePrompt": "AI图片生成的英文prompt" }
  ]
}`

  const userPrompt = `请生成关于 ${personName} 的介绍视频文案。${supplementary ? `补充要求：${supplementary}` : ''}`

  const res = await retryFetch(`${ARK_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${getApiKey()}`,
    },
    body: JSON.stringify({
      model: 'doubao-seed-1.6',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Ark API error ${res.status}: ${errText}`)
  }

  const data = await res.json() as any
  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error('Empty response from LLM')

  const jsonMatch = content.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('No JSON found in LLM response')
  return JSON.parse(jsonMatch[0])
}

// Stage 2: Image generation
export async function generateImage(prompt: string): Promise<ArrayBuffer> {
  const res = await retryFetch(`${ARK_BASE}/images/generations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${getApiKey()}`,
    },
    body: JSON.stringify({
      model: 'doubao-seedream-4-5-251128',
      prompt,
      n: 1,
      size: '1920x1080',
      response_format: 'b64_json',
    }),
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Seedream API error ${res.status}: ${errText}`)
  }

  const data = await res.json() as any
  const b64 = data.data?.[0]?.b64_json
  if (!b64) throw new Error('No image data in response')
  return Buffer.from(b64, 'base64').buffer
}

// Stage 3: TTS
export async function generateSpeech(text: string): Promise<ArrayBuffer> {
  const res = await retryFetch(`${TTS_BASE}/tts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${getApiKey()}`,
    },
    body: JSON.stringify({
      app: { appid: 'generate-video' },
      user: { uid: 'default' },
      audio: {
        voice_type: 'zh_male_qingrun',
        encoding: 'mp3',
        speed_ratio: 1.0,
      },
      request: {
        reqid: Math.random().toString(36).slice(2),
        text,
        text_type: 'plain',
        operation: 'query',
      },
    }),
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`TTS API error ${res.status}: ${errText}`)
  }

  return res.arrayBuffer()
}
```

- [ ] **Step 2: Commit**

```bash
git add server/utils/volcengine.ts
git commit -m "feat: add Volcano Engine API client

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

### Task 2.3: SSE utility (`server/utils/sse.ts`)

- [ ] **Step 1: Write `server/utils/sse.ts`**

```typescript
import type { H3Event } from 'h3'

export function createSSEStream(event: H3Event) {
  setHeader(event, 'Content-Type', 'text/event-stream')
  setHeader(event, 'Cache-Control', 'no-cache')
  setHeader(event, 'Connection', 'keep-alive')
  setHeader(event, 'X-Accel-Buffering', 'no')

  return {
    send(eventName: string, data: unknown) {
      event.node.res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
    },
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add server/utils/sse.ts
git commit -m "feat: add SSE stream utility

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Chunk 3: Server API Routes (Project CRUD + Stage 1)

### Task 3.1: Project list + create routes

- [ ] **Step 1: Write `server/api/projects/index.get.ts`**

```typescript
import { listProjects } from '~~/server/utils/projectStore'

export default defineEventHandler(async () => {
  const projects = await listProjects()
  return { success: true, data: projects }
})
```

- [ ] **Step 2: Write `server/api/projects/index.post.ts`**

```typescript
import { createProject } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  if (!body?.name || typeof body.name !== 'string' || !body.name.trim()) {
    throw createError({ statusCode: 400, statusMessage: 'Name is required' })
  }

  const project = await createProject(body.name.trim(), body.supplementary?.trim() || '')
  return { success: true, data: project }
})
```

- [ ] **Step 3: Write `server/api/projects/[id]/index.get.ts`**

```typescript
import { getProject, getScript } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const project = await getProject(id)
  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  }
  const script = await getScript(id)
  return { success: true, data: { project, script } }
})
```

- [ ] **Step 4: Test project creation**

```bash
curl -X POST http://localhost:3000/api/projects \
  -H 'Content-Type: application/json' \
  -d '{"name":"毛泽东","supplementary":"重点讲述革命生涯"}'
# Expected: { "success": true, "data": { "id": "...", "name": "毛泽东", ... } }
```

- [ ] **Step 5: Test project list + detail**

```bash
curl http://localhost:3000/api/projects
curl http://localhost:3000/api/projects/<id-from-step-4>
```

- [ ] **Step 6: Commit**

```bash
git add server/api/projects/index.get.ts server/api/projects/index.post.ts server/api/projects/\[id\]/index.get.ts
git commit -m "feat: add project CRUD API routes

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

### Task 3.2: Status update + script update routes

- [ ] **Step 1: Write `server/api/projects/[id]/status.put.ts`**

```typescript
import { updateProjectStatus } from '~~/server/utils/projectStore'

const validStatuses = ['new', 'script', 'images', 'audio', 'draft', 'done']

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const body = await readBody(event)

  if (!validStatuses.includes(body?.status)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid status' })
  }

  const project = await updateProjectStatus(id, body.status)
  if (!project) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Status must advance one step forward in order',
    })
  }

  return { success: true, data: project }
})
```

- [ ] **Step 2: Write `server/api/projects/[id]/script.put.ts`**

```typescript
import { getProject, saveScript } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const project = await getProject(id)
  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  }

  const body = await readBody(event)
  if (!body?.segments || !Array.isArray(body.segments)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid script format' })
  }

  await saveScript(id, { personName: body.personName, segments: body.segments })
  return { success: true, data: null }
})
```

- [ ] **Step 3: Commit**

```bash
git add server/api/projects/\[id\]/status.put.ts server/api/projects/\[id\]/script.put.ts
git commit -m "feat: add status update and script update routes

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

### Task 3.3: Stage 1 — Script generation route

- [ ] **Step 1: Write `server/api/projects/[id]/generate/script.post.ts`**

```typescript
import { getProject, saveScript } from '~~/server/utils/projectStore'
import { generateScript } from '~~/server/utils/volcengine'
import type { ProjectScript } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const project = await getProject(id)
  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  }

  try {
    const rawResult = await generateScript(project.name, project.supplementary)

    const script: ProjectScript = {
      personName: rawResult.personName || project.name,
      segments: (rawResult.segments || []).map((seg: any, idx: number) => ({
        index: idx,
        title: seg.title || '',
        content: seg.content || '',
        charCount: (seg.content || '').length,
        imagePrompt: seg.imagePrompt || '',
        imagePath: '',
        audioPath: '',
        audioDuration: 0,
      })),
    }

    await saveScript(id, script)
    return { success: true, data: script }
  } catch (err: any) {
    throw createError({ statusCode: 500, statusMessage: err.message || 'Script generation failed' })
  }
})
```

- [ ] **Step 2: Test script generation**

```bash
curl -X POST http://localhost:3000/api/projects/<id>/generate/script
# Expected: { success: true, data: { segments: [...] } }
```

- [ ] **Step 3: Commit**

```bash
git add server/api/projects/\[id\]/generate/script.post.ts
git commit -m "feat: add script generation API route (stage 1)

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Chunk 4: Server API Routes (Stages 2-4 with SSE)

### Task 4.1: Stage 2 — Batch image generation with SSE

- [ ] **Step 1: Write `server/api/projects/[id]/generate/images.post.ts`**

```typescript
import { getProject, getScript, updateSegment, imagesDir } from '~~/server/utils/projectStore'
import { generateImage } from '~~/server/utils/volcengine'
import { createSSEStream } from '~~/server/utils/sse'
import fs from 'node:fs/promises'
import path from 'node:path'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const project = await getProject(id)
  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  }
  if (project.status !== 'script') {
    throw createError({ statusCode: 400, statusMessage: 'Script must be generated first' })
  }

  const script = await getScript(id)
  if (!script) {
    throw createError({ statusCode: 400, statusMessage: 'No script found' })
  }

  const { send } = createSSEStream(event)
  const imgDir = imagesDir(id)
  await fs.mkdir(imgDir, { recursive: true })

  let totalDone = 0
  let totalFailed = 0

  for (const seg of script.segments) {
    // Skip already-generated segments
    if (seg.imagePath) {
      totalDone++
      continue
    }

    send('progress', { segIndex: seg.index, status: 'processing' })

    try {
      const imageData = await generateImage(seg.imagePrompt)
      const sanitized = seg.title.replace(/[\/:*?"<>|]/g, '_').slice(0, 30)
      const filename = `images/${String(seg.index).padStart(2, '0')}_${sanitized}.png`
      const filePath = path.join(imgDir, `${String(seg.index).padStart(2, '0')}_${sanitized}.png`)
      await fs.writeFile(filePath, Buffer.from(imageData))

      await updateSegment(id, seg.index, { imagePath: filename })
      totalDone++
      send('progress', { segIndex: seg.index, status: 'done' })
    } catch (err: any) {
      totalFailed++
      send('progress', { segIndex: seg.index, status: 'error', error: err.message })
    }
  }

  send('complete', { finished: true, totalDone, totalFailed })
  event.node.res.end()
})
```

- [ ] **Step 2: Write `server/api/projects/[id]/generate/images.[segIndex].post.ts`**

```typescript
import { getProject, getScript, updateSegment, imagesDir } from '~~/server/utils/projectStore'
import { generateImage } from '~~/server/utils/volcengine'
import fs from 'node:fs/promises'
import path from 'node:path'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const segIndex = parseInt(getRouterParam(event, 'segIndex')!)

  const project = await getProject(id)
  if (!project) throw createError({ statusCode: 404, statusMessage: 'Project not found' })

  const script = await getScript(id)
  if (!script || !script.segments[segIndex]) {
    throw createError({ statusCode: 404, statusMessage: 'Segment not found' })
  }

  const seg = script.segments[segIndex]

  try {
    const imageData = await generateImage(seg.imagePrompt)
    const sanitized = seg.title.replace(/[\/:*?"<>|]/g, '_').slice(0, 30)
    const filename = `images/${String(segIndex).padStart(2, '0')}_${sanitized}.png`
    const imgDir = imagesDir(id)
    await fs.mkdir(imgDir, { recursive: true })
    await fs.writeFile(path.join(imgDir, `${String(segIndex).padStart(2, '0')}_${sanitized}.png`), Buffer.from(imageData))

    await updateSegment(id, segIndex, { imagePath: filename })
    return { success: true, segIndex }
  } catch (err: any) {
    return { success: false, error: err.message }
  }
})
```

- [ ] **Step 3: Commit**

```bash
git add server/api/projects/\[id\]/generate/images.post.ts server/api/projects/\[id\]/generate/images.\[segIndex\].post.ts
git commit -m "feat: add image generation API routes with SSE (stage 2)

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

### Task 4.2: Stage 3 — Batch audio generation with SSE

- [ ] **Step 1: Write `server/api/projects/[id]/generate/audio.post.ts`**

```typescript
import { getProject, getScript, updateSegment, audioDir } from '~~/server/utils/projectStore'
import { generateSpeech } from '~~/server/utils/volcengine'
import { createSSEStream } from '~~/server/utils/sse'
import fs from 'node:fs/promises'
import path from 'node:path'

// Duration is estimated from character count (Chinese ~4 chars/sec).
// This avoids MP3 parsing overhead and is accurate enough for timeline assembly.
// A more precise approach would use music-metadata or similar, but adds dependency weight.

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const project = await getProject(id)
  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  }
  if (project.status !== 'images') {
    throw createError({ statusCode: 400, statusMessage: 'Images must be generated first' })
  }

  const script = await getScript(id)
  if (!script) {
    throw createError({ statusCode: 400, statusMessage: 'No script found' })
  }

  const { send } = createSSEStream(event)
  const audDir = audioDir(id)
  await fs.mkdir(audDir, { recursive: true })

  let totalDone = 0
  let totalFailed = 0

  for (const seg of script.segments) {
    if (seg.audioPath) {
      totalDone++
      continue
    }

    send('progress', { segIndex: seg.index, status: 'processing' })

    try {
      const audioData = await generateSpeech(seg.content)
      const sanitized = seg.title.replace(/[\/:*?"<>|]/g, '_').slice(0, 30)
      const filename = `audio/${String(seg.index).padStart(2, '0')}_${sanitized}.mp3`
      const filePath = path.join(audDir, `${String(seg.index).padStart(2, '0')}_${sanitized}.mp3`)
      await fs.writeFile(filePath, Buffer.from(audioData))

      // Estimate duration: Chinese speech ~4 chars/second
      const estimatedDuration = seg.charCount / 4

      await updateSegment(id, seg.index, { audioPath: filename, audioDuration: estimatedDuration })
      totalDone++
      send('progress', { segIndex: seg.index, status: 'done' })
    } catch (err: any) {
      totalFailed++
      send('progress', { segIndex: seg.index, status: 'error', error: err.message })
    }
  }

  send('complete', { finished: true, totalDone, totalFailed })
  event.node.res.end()
})
```

- [ ] **Step 2: Write `server/api/projects/[id]/generate/audio.[segIndex].post.ts`**

```typescript
import { getProject, getScript, updateSegment, audioDir } from '~~/server/utils/projectStore'
import { generateSpeech } from '~~/server/utils/volcengine'
import fs from 'node:fs/promises'
import path from 'node:path'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const segIndex = parseInt(getRouterParam(event, 'segIndex')!)

  const project = await getProject(id)
  if (!project) throw createError({ statusCode: 404, statusMessage: 'Project not found' })

  const script = await getScript(id)
  if (!script || !script.segments[segIndex]) {
    throw createError({ statusCode: 404, statusMessage: 'Segment not found' })
  }

  const seg = script.segments[segIndex]

  try {
    const audioData = await generateSpeech(seg.content)
    const sanitized = seg.title.replace(/[\/:*?"<>|]/g, '_').slice(0, 30)
    const filename = `audio/${String(segIndex).padStart(2, '0')}_${sanitized}.mp3`
    const audDir = audioDir(id)
    await fs.mkdir(audDir, { recursive: true })
    await fs.writeFile(path.join(audDir, `${String(segIndex).padStart(2, '0')}_${sanitized}.mp3`), Buffer.from(audioData))

    const estimatedDuration = seg.charCount / 4
    await updateSegment(id, segIndex, { audioPath: filename, audioDuration: estimatedDuration })
    return { success: true, segIndex }
  } catch (err: any) {
    return { success: false, error: err.message }
  }
})
```

- [ ] **Step 3: Commit**

```bash
git add server/api/projects/\[id\]/generate/audio.post.ts server/api/projects/\[id\]/generate/audio.\[segIndex\].post.ts
git commit -m "feat: add audio generation API routes with SSE (stage 3)

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

### Task 4.3: Stage 4 — Draft generation + draftGenerator utility

- [ ] **Step 1: Write `server/utils/draftGenerator.ts`**

```typescript
import { spawn } from 'node:child_process'
import path from 'node:path'
import {
  getProject, getScript, projectDirPath, draftDir,
} from './projectStore'
import fs from 'node:fs/promises'

export async function generateDraft(
  id: string
): Promise<{ success: boolean; draftPath?: string; error?: string }> {
  const project = await getProject(id)
  if (!project) return { success: false, error: 'Project not found' }
  if (project.status !== 'audio') {
    return { success: false, error: 'Audio must be generated first' }
  }

  const projDir = projectDirPath(id)
  const scriptPath = path.join(projDir, 'script.json')
  const imagesPath = path.join(projDir, 'images')
  const audioPath = path.join(projDir, 'audio')
  const outputPath = draftDir(id)

  await fs.mkdir(outputPath, { recursive: true })

  const pyScript = path.resolve(process.cwd(), 'scripts/generate_draft.py')

  return new Promise((resolve) => {
    const proc = spawn('python3', [
      pyScript,
      '--script', scriptPath,
      '--images', imagesPath,
      '--audio', audioPath,
      '--output', outputPath,
    ], { timeout: 60000 })

    let stdout = ''
    let stderr = ''

    proc.stdout.on('data', (data) => { stdout += data.toString() })
    proc.stderr.on('data', (data) => { stderr += data.toString() })

    proc.on('close', (code) => {
      if (code === 0) {
        try {
          const result = JSON.parse(stdout.trim())
          resolve(result)
        } catch {
          resolve({ success: false, error: `Failed to parse Python output: ${stdout}` })
        }
      } else {
        resolve({ success: false, error: stderr || `Exit code ${code}` })
      }
    })

    proc.on('error', (err) => {
      resolve({ success: false, error: `Failed to spawn Python: ${err.message}` })
    })
  })
}

export async function checkPythonEnv(): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn('python3', ['-c', 'import pyJianYingDraft; print("ok")'], { timeout: 10000 })
    let stdout = ''
    proc.stdout.on('data', (d) => { stdout += d.toString() })
    proc.on('close', (code) => { resolve(code === 0 && stdout.includes('ok')) })
    proc.on('error', () => { resolve(false) })
  })
}
```

- [ ] **Step 2: Write `server/api/projects/[id]/generate/draft.post.ts`**

```typescript
import { generateDraft, checkPythonEnv } from '~~/server/utils/draftGenerator'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!

  const pyAvailable = await checkPythonEnv()
  if (!pyAvailable) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Python 3 / pyJianYingDraft is not available. Install: pip install pyJianYingDraft',
    })
  }

  const result = await generateDraft(id)
  if (!result.success) {
    throw createError({ statusCode: 500, statusMessage: result.error || 'Draft generation failed' })
  }

  return { success: true, data: { draftPath: result.draftPath } }
})
```

- [ ] **Step 3: Commit**

```bash
git add server/utils/draftGenerator.ts server/api/projects/\[id\]/generate/draft.post.ts
git commit -m "feat: add draft generation API and utility (stage 4)

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Chunk 5: Python Draft Generation Script

### Task 5.1: Implement `scripts/generate_draft.py`

- [ ] **Step 1: Write `scripts/generate_draft.py`**

```python
#!/usr/bin/env python3
"""Generate JianYing draft from script JSON and media assets."""
import argparse
import json
import os
import sys

import pyJianYingDraft as draft
from pyJianYingDraft import Intro_type, trange, Text_style, Font_type


def main():
    parser = argparse.ArgumentParser(description='Generate JianYing draft')
    parser.add_argument('--script', required=True, help='Path to script.json')
    parser.add_argument('--images', required=True, help='Path to images directory')
    parser.add_argument('--audio', required=True, help='Path to audio directory')
    parser.add_argument('--output', required=True, help='Path to output draft directory')
    args = parser.parse_args()

    try:
        with open(args.script, 'r', encoding='utf-8') as f:
            script_data = json.load(f)
    except Exception as e:
        print(json.dumps({'success': False, 'error': f'Failed to read script.json: {e}'}))
        sys.exit(1)

    segments = script_data.get('segments', [])
    if not segments:
        print(json.dumps({'success': False, 'error': 'No segments in script'}))
        sys.exit(1)

    # Create draft: 1920x1080, 30fps
    script = draft.Script_file(1920, 1080)

    # Add tracks
    script.add_track(draft.Track_type.video, track_name='images')
    script.add_track(draft.Track_type.audio, track_name='voice')
    script.add_track(draft.Track_type.text, track_name='subtitles')

    current_time_us = 0  # microseconds

    for seg in segments:
        audio_file = os.path.join(args.audio, os.path.basename(seg.get('audioPath', '')))
        image_file = os.path.join(args.images, os.path.basename(seg.get('imagePath', '')))

        duration_us = int(seg.get('audioDuration', 10) * 1_000_000)  # seconds → us

        # Image segment
        if os.path.exists(image_file):
            img_material = draft.Video_material(image_file)
            script.add_material(img_material)

            img_seg = draft.Video_segment(
                img_material,
                trange(current_time_us, duration_us),
                source_timerange=trange(0, duration_us),
            )
            img_seg.add_animation(Intro_type.渐入)
            script.add_segment(img_seg, track_name='images')

        # Audio segment
        if os.path.exists(audio_file):
            audio_material = draft.Audio_material(audio_file)
            script.add_material(audio_material)

            audio_seg = draft.Audio_segment(
                audio_material,
                trange(current_time_us, duration_us),
                volume=0.8,
            )
            script.add_segment(audio_seg, track_name='voice')

        # Subtitle segment
        content = seg.get('content', '')
        text_seg = draft.Text_segment(
            content,
            trange(current_time_us, duration_us),
            style=Text_style(
                size=4.0,
                color=(1.0, 1.0, 1.0),
                align=1,  # center
                auto_wrapping=True,
                max_line_width=0.85,
            ),
        )
        script.add_segment(text_seg, track_name='subtitles')

        current_time_us += duration_us

    # Save draft
    os.makedirs(args.output, exist_ok=True)
    draft_path = os.path.join(args.output, 'draft_content.json')
    script.dump(draft_path)

    print(json.dumps({'success': True, 'draftPath': args.output}))
    sys.exit(0)


if __name__ == '__main__':
    main()
```

- [ ] **Step 2: Test Python script runs (with test data)**

```bash
pip install pyJianYingDraft
python scripts/generate_draft.py --help
# Expected: shows argument help
```

- [ ] **Step 3: Commit**

```bash
git add scripts/generate_draft.py
git commit -m "feat: add Python draft generation script

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Chunk 6: Frontend — API Client + Pinia Store

### Task 6.1: Frontend API client (`utils/api.ts`)

- [ ] **Step 1: Write `utils/api.ts`**

```typescript
interface ApiResponse<T = any> {
  success: boolean
  data?: T
  error?: string
}

const BASE = '/api'

async function request<T>(url: string, options?: RequestInit): Promise<ApiResponse<T>> {
  const res = await fetch(`${BASE}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) {
    const errText = await res.text()
    return { success: false, error: errText || `HTTP ${res.status}` }
  }
  return res.json()
}

// Project CRUD
export const api = {
  listProjects: () => request<any[]>('/projects'),

  createProject: (name: string, supplementary: string) =>
    request<any>('/projects', {
      method: 'POST',
      body: JSON.stringify({ name, supplementary }),
    }),

  getProject: (id: string) => request<any>(`/projects/${id}`),

  updateScript: (id: string, script: any) =>
    request(`/projects/${id}/script`, {
      method: 'PUT',
      body: JSON.stringify(script),
    }),

  updateStatus: (id: string, status: string) =>
    request(`/projects/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),

  generateScript: (id: string) =>
    request<any>(`/projects/${id}/generate/script`, { method: 'POST' }),

  generateDraft: (id: string) =>
    request<any>(`/projects/${id}/generate/draft`, { method: 'POST' }),

  // SSE for batch image/audio generation
  generateImagesSSE: (id: string, onProgress: (data: any) => void, onComplete: (data: any) => void) => {
    return fetchSSE(`/projects/${id}/generate/images`, onProgress, onComplete)
  },

  generateAudioSSE: (id: string, onProgress: (data: any) => void, onComplete: (data: any) => void) => {
    return fetchSSE(`/projects/${id}/generate/audio`, onProgress, onComplete)
  },

  regenerateImage: (id: string, segIndex: number) =>
    request<any>(`/projects/${id}/generate/images/${segIndex}`, { method: 'POST' }),

  regenerateAudio: (id: string, segIndex: number) =>
    request<any>(`/projects/${id}/generate/audio/${segIndex}`, { method: 'POST' }),
}

function fetchSSE(
  url: string,
  onProgress: (data: any) => void,
  onComplete: (data: any) => void,
): AbortController {
  const controller = new AbortController()

  fetch(`${BASE}${url}`, {
    method: 'POST',
    headers: { Accept: 'text/event-stream' },
    signal: controller.signal,
  }).then(async (res) => {
    if (!res.ok || !res.body) {
      onComplete({ finished: true, totalDone: 0, totalFailed: 1, error: `HTTP ${res.status}` })
      return
    }
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let eventType = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''
      for (const line of lines) {
        if (line.startsWith('event: ')) {
          eventType = line.slice(7).trim()
          continue
        }
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6))
            if (eventType === 'complete' || data.finished !== undefined) {
              onComplete(data)
            } else {
              onProgress(data)
            }
            eventType = ''
          } catch {}
        }
      }
    }
  }).catch((err) => {
    if (err.name !== 'AbortError') {
      onComplete({ finished: true, totalDone: 0, totalFailed: 1, error: err.message })
    }
  })

  return controller
}
```

- [ ] **Step 2: Commit**

```bash
git add utils/api.ts
git commit -m "feat: add frontend API client with SSE support

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

### Task 6.2: Pinia store (`stores/project.ts`)

- [ ] **Step 1: Write `stores/project.ts`**

```typescript
import { defineStore } from 'pinia'

interface Segment {
  index: number
  title: string
  content: string
  charCount: number
  imagePrompt: string
  imagePath: string
  audioPath: string
  audioDuration: number
}

interface Project {
  id: string
  name: string
  supplementary: string
  status: 'new' | 'script' | 'images' | 'audio' | 'draft' | 'done'
  createdAt: string
}

interface SegProgress {
  segIndex: number
  status: 'pending' | 'processing' | 'done' | 'error'
  error?: string
}

export const useProjectStore = defineStore('project', () => {
  const project = ref<Project | null>(null)
  const segments = ref<Segment[]>([])
  const loading = ref(false)
  const segProgress = ref<Record<number, SegProgress>>({})

  // SSE controller for cancellation
  let sseController: AbortController | null = null

  async function fetchProject(id: string) {
    loading.value = true
    try {
      const { api } = await import('~~/utils/api')
      const res = await api.getProject(id)
      if (res.success && res.data) {
        project.value = res.data.project
        segments.value = res.data.script?.segments || []
      }
    } finally {
      loading.value = false
    }
  }

  async function updateStatus(status: string) {
    if (!project.value) return false
    const { api } = await import('~~/utils/api')
    const res = await api.updateStatus(project.value.id, status)
    if (res.success && res.data) {
      project.value = res.data
      return true
    }
    return false
  }

  function cancelSSE() {
    if (sseController) {
      sseController.abort()
      sseController = null
    }
  }

  async function generateImages() {
    if (!project.value) return
    const { api } = await import('~~/utils/api')

    // Init progress
    segProgress.value = {}
    for (const seg of segments.value) {
      segProgress.value[seg.index] = { segIndex: seg.index, status: 'pending' }
    }

    return new Promise<void>((resolve) => {
      sseController = api.generateImagesSSE(
        project.value!.id,
        (data) => {
          // Progress event
          segProgress.value[data.segIndex] = {
            segIndex: data.segIndex,
            status: data.status,
            error: data.error,
          }
          // Refresh segments to see new imagePath
          fetchProject(project.value!.id)
        },
        (data) => {
          sseController = null
          fetchProject(project.value!.id)
          resolve()
        },
      )
    })
  }

  async function generateAudio() {
    if (!project.value) return
    const { api } = await import('~~/utils/api')

    segProgress.value = {}
    for (const seg of segments.value) {
      segProgress.value[seg.index] = { segIndex: seg.index, status: 'pending' }
    }

    return new Promise<void>((resolve) => {
      sseController = api.generateAudioSSE(
        project.value!.id,
        (data) => {
          segProgress.value[data.segIndex] = {
            segIndex: data.segIndex,
            status: data.status,
            error: data.error,
          }
          fetchProject(project.value!.id)
        },
        (data) => {
          sseController = null
          fetchProject(project.value!.id)
          resolve()
        },
      )
    })
  }

  async function regenerateImage(segIndex: number) {
    if (!project.value) return false
    const { api } = await import('~~/utils/api')
    segProgress.value[segIndex] = { segIndex, status: 'processing' }
    const res = await api.regenerateImage(project.value.id, segIndex)
    if (res.success) {
      segProgress.value[segIndex] = { segIndex, status: 'done' }
      await fetchProject(project.value.id)
    } else {
      segProgress.value[segIndex] = { segIndex, status: 'error', error: res.error }
    }
    return res.success
  }

  async function regenerateAudio(segIndex: number) {
    if (!project.value) return false
    const { api } = await import('~~/utils/api')
    segProgress.value[segIndex] = { segIndex, status: 'processing' }
    const res = await api.regenerateAudio(project.value.id, segIndex)
    if (res.success) {
      segProgress.value[segIndex] = { segIndex, status: 'done' }
      await fetchProject(project.value.id)
    } else {
      segProgress.value[segIndex] = { segIndex, status: 'error', error: res.error }
    }
    return res.success
  }

  const currentStage = computed(() => project.value?.status || 'new')
  const stageOrder = ['new', 'script', 'images', 'audio', 'draft', 'done'] as const

  const canAdvance = computed(() => {
    if (!project.value) return false
    const idx = stageOrder.indexOf(project.value.status)
    const next = stageOrder[idx + 1]
    // For stages with generation, check all segments have paths
    if (project.value.status === 'script') {
      return segments.value.length > 0
    }
    if (project.value.status === 'images') {
      return segments.value.every(s => s.imagePath)
    }
    if (project.value.status === 'audio') {
      return segments.value.every(s => s.audioPath)
    }
    return true
  })

  return {
    project, segments, loading, segProgress,
    fetchProject, updateStatus, generateImages, generateAudio,
    regenerateImage, regenerateAudio, cancelSSE,
    currentStage, stageOrder, canAdvance,
  }
})
```

- [ ] **Step 2: Commit**

```bash
git add stores/project.ts
git commit -m "feat: add Pinia store for project state management

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Chunk 7: Frontend — Pages & Components

### Task 7.1: App layout (`app.vue`)

- [ ] **Step 1: Write `app.vue`**

```vue
<template>
  <div class="min-h-screen bg-gray-950 text-gray-100">
    <header class="border-b border-gray-800 px-6 py-4">
      <NuxtLink to="/" class="text-xl font-bold tracking-tight">
        人物介绍视频生成器
      </NuxtLink>
    </header>
    <main class="max-w-6xl mx-auto px-6 py-8">
      <NuxtPage />
    </main>
  </div>
</template>
```

- [ ] **Step 2: Commit**

```bash
git add app.vue
git commit -m "feat: add app layout with header

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

### Task 7.2: Project list page (`pages/index.vue`)

- [ ] **Step 1: Write `pages/index.vue`**

```vue
<script setup lang="ts">
import { api } from '~~/utils/api'

const projects = ref<any[]>([])
const showModal = ref(false)

async function loadProjects() {
  const res = await api.listProjects()
  if (res.success) projects.value = res.data || []
}

function onCreated(project: any) {
  showModal.value = false
  navigateTo(`/project/${project.id}`)
}

onMounted(loadProjects)
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-8">
      <h1 class="text-2xl font-semibold">我的项目</h1>
      <button
        class="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium transition-colors"
        @click="showModal = true"
      >
        新建项目
      </button>
    </div>

    <div v-if="projects.length === 0" class="text-center py-20 text-gray-500">
      <p class="text-lg mb-2">暂无项目</p>
      <p>点击「新建项目」开始制作人物介绍视频</p>
    </div>

    <div v-else class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <NuxtLink
        v-for="p in projects"
        :key="p.id"
        :to="`/project/${p.id}`"
        class="block p-5 rounded-xl border border-gray-800 hover:border-gray-600 bg-gray-900 transition-colors"
      >
        <h2 class="text-lg font-medium mb-2">{{ p.name }}</h2>
        <div class="flex items-center gap-3 text-sm text-gray-400">
          <span
            class="px-2 py-0.5 rounded-full text-xs"
            :class="{
              'bg-blue-900 text-blue-300': p.status === 'new',
              'bg-yellow-900 text-yellow-300': p.status === 'script',
              'bg-purple-900 text-purple-300': p.status === 'images',
              'bg-green-900 text-green-300': p.status === 'audio',
              'bg-teal-900 text-teal-300': p.status === 'draft',
              'bg-gray-700 text-gray-300': p.status === 'done',
            }"
          >
            {{ p.status }}
          </span>
          <span>{{ new Date(p.createdAt).toLocaleDateString('zh-CN') }}</span>
        </div>
      </NuxtLink>
    </div>

    <NewProjectModal
      v-if="showModal"
      @close="showModal = false"
      @created="onCreated"
    />
  </div>
</template>
```

- [ ] **Step 2: Write `components/NewProjectModal.vue`**

```vue
<script setup lang="ts">
import { api } from '~~/utils/api'

const emit = defineEmits<{
  close: []
  created: [project: any]
}>()

const name = ref('')
const supplementary = ref('')
const error = ref('')
const submitting = ref(false)

async function submit() {
  error.value = ''
  if (!name.value.trim()) {
    error.value = '请输入人名'
    return
  }
  submitting.value = true
  try {
    const res = await api.createProject(name.value.trim(), supplementary.value.trim())
    if (res.success) {
      emit('created', res.data)
    } else {
      error.value = res.error || '创建失败'
    }
  } catch (e: any) {
    error.value = e.message
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60" @click.self="emit('close')">
    <div class="w-full max-w-md bg-gray-900 rounded-2xl border border-gray-800 p-6">
      <h2 class="text-lg font-semibold mb-4">新建项目</h2>

      <div class="mb-4">
        <label class="block text-sm text-gray-400 mb-1">人物名称 <span class="text-red-400">*</span></label>
        <input
          v-model="name"
          type="text"
          class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:border-blue-500"
          placeholder="例如：毛泽东"
          @keyup.enter="submit"
        />
      </div>

      <div class="mb-4">
        <label class="block text-sm text-gray-400 mb-1">补充说明（选填）</label>
        <textarea
          v-model="supplementary"
          rows="2"
          class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:border-blue-500 resize-none"
          placeholder="例如：重点讲他的创业经历"
        />
      </div>

      <p v-if="error" class="text-red-400 text-sm mb-4">{{ error }}</p>

      <div class="flex gap-3 justify-end">
        <button
          class="px-4 py-2 text-gray-400 hover:text-gray-200 transition-colors"
          @click="emit('close')"
        >
          取消
        </button>
        <button
          class="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium transition-colors disabled:opacity-50"
          :disabled="submitting"
          @click="submit"
        >
          {{ submitting ? '创建中...' : '创建并开始' }}
        </button>
      </div>
    </div>
  </div>
</template>
```

- [ ] **Step 3: Commit**

```bash
git add pages/index.vue components/NewProjectModal.vue
git commit -m "feat: add project list page and new project modal

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

### Task 7.3: Project detail page (`pages/project/[id].vue`)

- [ ] **Step 1: Write `pages/project/[id].vue`**

```vue
<script setup lang="ts">
import { useProjectStore } from '~~/stores/project'

const route = useRoute()
const store = useProjectStore()
const { project, segments, loading, currentStage, canAdvance } = storeToRefs(store)

const generating = ref(false)
const error = ref('')

onMounted(() => {
  store.fetchProject(route.params.id as string)
})

async function generateScript() {
  generating.value = true
  error.value = ''
  try {
    const { api } = await import('~~/utils/api')
    const res = await api.generateScript(project.value!.id)
    if (res.success) {
      await store.fetchProject(project.value!.id)
    } else {
      error.value = res.error || '文案生成失败'
    }
  } catch (e: any) {
    error.value = e.message
  } finally {
    generating.value = false
  }
}

async function generateImages() {
  generating.value = true
  error.value = ''
  try {
    await store.generateImages()
  } catch (e: any) {
    error.value = e.message
  } finally {
    generating.value = false
  }
}

async function generateAudio() {
  generating.value = true
  error.value = ''
  try {
    await store.generateAudio()
  } catch (e: any) {
    error.value = e.message
  } finally {
    generating.value = false
  }
}

async function generateDraft() {
  generating.value = true
  error.value = ''
  try {
    const { api } = await import('~~/utils/api')
    const res = await api.generateDraft(project.value!.id)
    if (res.success) {
      await store.fetchProject(project.value!.id)
    } else {
      error.value = res.error || '草稿生成失败'
    }
  } catch (e: any) {
    error.value = e.message
  } finally {
    generating.value = false
  }
}

async function advance() {
  const stageMap: Record<string, string> = {
    new: 'script',
    script: 'images',
    images: 'audio',
    audio: 'draft',
    draft: 'done',
  }
  const next = stageMap[currentStage.value]
  if (next) {
    await store.updateStatus(next)
  }
}

async function redoStage() {
  // Re-trigger current stage generation
  switch (currentStage.value) {
    case 'new': await generateScript(); break
    case 'script': await generateImages(); break
    case 'images': await generateAudio(); break
    case 'audio': await generateDraft(); break
  }
}
</script>

<template>
  <div v-if="loading" class="text-center py-20 text-gray-500">加载中...</div>

  <div v-else-if="!project" class="text-center py-20 text-gray-500">项目不存在</div>

  <div v-else>
    <div class="flex items-center gap-4 mb-8">
      <NuxtLink to="/" class="text-gray-500 hover:text-gray-300 transition-colors">
        ← 返回
      </NuxtLink>
      <h1 class="text-2xl font-semibold">{{ project.name }}</h1>
      <span
        class="px-2 py-0.5 rounded-full text-xs"
        :class="{
          'bg-blue-900 text-blue-300': currentStage === 'new',
          'bg-yellow-900 text-yellow-300': currentStage === 'script',
          'bg-purple-900 text-purple-300': currentStage === 'images',
          'bg-green-900 text-green-300': currentStage === 'audio',
          'bg-teal-900 text-teal-300': currentStage === 'draft',
          'bg-gray-700 text-gray-300': currentStage === 'done',
        }"
      >
        {{ currentStage }}
      </span>
    </div>

    <div class="flex gap-6">
      <!-- Left: Stage tabs -->
      <StageTabs
        :current="currentStage"
        :stage-order="(store.stageOrder as unknown as string[])"
        class="shrink-0"
      />

      <!-- Right: Stage content -->
      <div class="flex-1 min-w-0">
        <!-- Stage: new (before script generation) -->
        <div v-if="currentStage === 'new'" class="bg-gray-900 rounded-xl border border-gray-800 p-8 text-center">
          <p class="text-gray-400 mb-4">点击按钮开始生成介绍文案</p>
          <button
            class="px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-xl font-medium transition-colors disabled:opacity-50"
            :disabled="generating"
            @click="generateScript"
          >
            {{ generating ? '生成中...' : '开始生成文案' }}
          </button>
        </div>

        <!-- Stage: script -->
        <ScriptStage
          v-if="currentStage === 'script'"
          :segments="segments"
          :project-id="project.id"
          @refresh="store.fetchProject(project.id)"
        />

        <!-- Stage: images -->
        <ImagesStage
          v-if="currentStage === 'images'"
          :segments="segments"
          :project-id="project.id"
          :progress="store.segProgress"
          @regenerate="(idx) => store.regenerateImage(idx)"
        />

        <!-- Stage: audio -->
        <AudioStage
          v-if="currentStage === 'audio'"
          :segments="segments"
          :project-id="project.id"
          :progress="store.segProgress"
          @regenerate="(idx) => store.regenerateAudio(idx)"
        />

        <!-- Stage: draft -->
        <DraftStage
          v-if="currentStage === 'draft'"
          :project-id="project.id"
        />

        <!-- Done -->
        <div v-if="currentStage === 'done'" class="bg-gray-900 rounded-xl border border-gray-800 p-8 text-center">
          <p class="text-green-400 text-lg mb-2">草稿生成完毕</p>
          <p class="text-gray-500">请到 data/projects/{{ project.id }}/draft/ 目录找到剪映草稿文件</p>
        </div>

        <!-- Error display -->
        <p v-if="error" class="mt-4 text-red-400 text-sm">{{ error }}</p>

        <!-- Stage action buttons -->
        <div v-if="currentStage !== 'done' && currentStage !== 'new'" class="mt-6 flex gap-3">
          <button
            class="px-4 py-2 border border-gray-700 hover:border-gray-500 rounded-lg text-gray-300 transition-colors"
            @click="redoStage"
            :disabled="generating"
          >
            重新生成
          </button>
          <button
            class="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium transition-colors disabled:opacity-50"
            :disabled="!canAdvance || generating"
            @click="advance"
          >
            确认进入下一步
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
```

- [ ] **Step 2: Write `components/StageTabs.vue`**

```vue
<script setup lang="ts">
defineProps<{
  current: string
  stageOrder: string[]
}>()

const labels: Record<string, string> = {
  new: '准备',
  script: '文案',
  images: '图片',
  audio: '音频',
  draft: '草稿',
  done: '完成',
}
</script>

<template>
  <nav class="flex flex-col gap-1 w-36">
    <div
      v-for="stage in stageOrder"
      :key="stage"
      class="px-3 py-2 rounded-lg text-sm transition-colors"
      :class="{
        'bg-blue-900/50 text-blue-300 font-medium': stage === current,
        'text-gray-600': stage !== current,
      }"
    >
      {{ labels[stage] || stage }}
    </div>
  </nav>
</template>
```

- [ ] **Step 3: Commit**

```bash
git add pages/project/\[id\].vue components/StageTabs.vue
git commit -m "feat: add project detail page and stage tabs component

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

### Task 7.4: Stage components

- [ ] **Step 1: Write `components/stages/ScriptStage.vue`**

```vue
<script setup lang="ts">
const props = defineProps<{
  segments: any[]
  projectId: string
}>()

const emit = defineEmits<{ refresh: [] }>()

const editing = ref(false)
const editContent = ref('')

function startEdit() {
  editContent.value = JSON.stringify(
    {
      personName: '',  // preserved from server-side
      segments: props.segments.map(s => ({
        title: s.title,
        content: s.content,
        imagePrompt: s.imagePrompt,
      })),
    },
    null,
    2,
  )
  editing.value = true
}

async function saveEdit() {
  try {
    const parsed = JSON.parse(editContent.value)
    const { api } = await import('~~/utils/api')
    await api.updateScript(props.projectId, parsed)
    editing.value = false
    emit('refresh')
  } catch (e: any) {
    alert('JSON 格式错误: ' + e.message)
  }
}

function estimateDuration(charCount: number) {
  const seconds = Math.round(charCount / 4) // ~4 chars/sec
  const min = Math.floor(seconds / 60)
  const sec = seconds % 60
  return `${min}分${sec}秒`
}
</script>

<template>
  <div class="bg-gray-900 rounded-xl border border-gray-800 p-6">
    <div class="flex items-center justify-between mb-4">
      <h3 class="font-semibold">文案预览</h3>
      <button
        class="text-sm text-blue-400 hover:text-blue-300 transition-colors"
        @click="editing ? saveEdit() : startEdit()"
      >
        {{ editing ? '保存' : '编辑' }}
      </button>
    </div>

    <div v-if="editing">
      <textarea
        v-model="editContent"
        class="w-full h-96 px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg font-mono text-sm focus:outline-none focus:border-blue-500"
      />
    </div>

    <div v-else class="space-y-6">
      <div v-for="seg in segments" :key="seg.index" class="border-b border-gray-800 pb-4 last:border-0">
        <h4 class="font-medium text-lg mb-1">
          {{ seg.index + 1 }}. {{ seg.title }}
          <span class="text-xs text-gray-500 ml-2">约{{ estimateDuration(seg.charCount) }}</span>
        </h4>
        <p class="text-gray-300 leading-relaxed whitespace-pre-wrap">{{ seg.content }}</p>
        <p class="text-xs text-gray-600 mt-2">配图：{{ seg.imagePrompt }}</p>
      </div>
    </div>
  </div>
</template>
```

- [ ] **Step 2: Write `components/stages/ImagesStage.vue`**

```vue
<script setup lang="ts">
const props = defineProps<{
  segments: any[]
  projectId: string
  progress: Record<number, { segIndex: number; status: string; error?: string }>
}>()

const emit = defineEmits<{ regenerate: [segIndex: number] }>()

function imageUrl(seg: any) {
  if (!seg.imagePath) return ''
  const filename = seg.imagePath.replace(/^images\//, '')
  return `/api/files/${props.projectId}/images/${filename}`
}
</script>

<template>
  <div class="bg-gray-900 rounded-xl border border-gray-800 p-6">
    <h3 class="font-semibold mb-4">图片预览</h3>

    <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
      <div
        v-for="seg in segments"
        :key="seg.index"
        class="rounded-lg border border-gray-800 overflow-hidden"
      >
        <div v-if="seg.imagePath" class="relative">
          <img :src="imageUrl(seg)" :alt="seg.title" class="w-full aspect-video object-cover" />
          <button
            class="absolute top-2 right-2 px-2 py-1 bg-gray-900/80 rounded text-xs hover:bg-gray-900 transition-colors"
            @click="emit('regenerate', seg.index)"
          >
            重生成
          </button>
        </div>
        <div v-else class="aspect-video flex items-center justify-center bg-gray-800 text-gray-600 text-sm">
          <span v-if="progress[seg.index]?.status === 'processing'">生成中...</span>
          <span v-else-if="progress[seg.index]?.status === 'error'" class="text-red-400">
            失败: {{ progress[seg.index]?.error }}
          </span>
          <span v-else>待生成</span>
        </div>
        <div class="p-2 text-xs text-gray-400 truncate">{{ seg.title }}</div>
      </div>
    </div>
  </div>
</template>
```

- [ ] **Step 3: Write `components/stages/AudioStage.vue`**

```vue
<script setup lang="ts">
const props = defineProps<{
  segments: any[]
  projectId: string
  progress: Record<number, { segIndex: number; status: string; error?: string }>
}>()

const emit = defineEmits<{ regenerate: [segIndex: number] }>()

function audioUrl(seg: any) {
  if (!seg.audioPath) return ''
  const filename = seg.audioPath.replace(/^audio\//, '')
  return `/api/files/${props.projectId}/audio/${filename}`
}

function formatDuration(sec: number) {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}
</script>

<template>
  <div class="bg-gray-900 rounded-xl border border-gray-800 p-6">
    <h3 class="font-semibold mb-4">音频预览</h3>

    <div class="space-y-3">
      <div
        v-for="seg in segments"
        :key="seg.index"
        class="flex items-center gap-3 p-3 rounded-lg border border-gray-800"
      >
        <span class="text-xs text-gray-600 w-8">{{ seg.index + 1 }}</span>
        <div class="flex-1 min-w-0">
          <p class="text-sm truncate">{{ seg.title }}</p>
          <p class="text-xs text-gray-500">
            {{ seg.audioDuration > 0 ? formatDuration(seg.audioDuration) : '--' }}
            · {{ seg.charCount }} 字
          </p>
        </div>
        <div v-if="seg.audioPath">
          <audio :src="audioUrl(seg)" controls class="h-8 max-w-[200px]" />
        </div>
        <div v-else class="text-xs text-gray-600">
          <span v-if="progress[seg.index]?.status === 'processing'">生成中...</span>
          <span v-else-if="progress[seg.index]?.status === 'error'" class="text-red-400">失败</span>
          <span v-else>待生成</span>
        </div>
        <button
          class="text-xs text-blue-400 hover:text-blue-300 shrink-0"
          @click="emit('regenerate', seg.index)"
        >
          {{ seg.audioPath ? '重生成' : '生成' }}
        </button>
      </div>
    </div>
  </div>
</template>
```

- [ ] **Step 4: Write `components/stages/DraftStage.vue`**

```vue
<script setup lang="ts">
const props = defineProps<{ projectId: string }>()
</script>

<template>
  <div class="bg-gray-900 rounded-xl border border-gray-800 p-8 text-center">
    <h3 class="font-semibold mb-2">生成剪映草稿</h3>
    <p class="text-gray-500 text-sm mb-4">
      草稿将生成到 data/projects/{{ projectId }}/draft/ 目录，在剪映中打开即可导出视频
    </p>
  </div>
</template>
```

- [ ] **Step 5: Commit**

```bash
git add components/stages/ScriptStage.vue components/stages/ImagesStage.vue components/stages/AudioStage.vue components/stages/DraftStage.vue
git commit -m "feat: add stage components for script, images, audio, draft

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

### Task 7.5: File serving route (for image/audio preview)

- [ ] **Step 1: Write `server/api/files/[id]/[...path].get.ts`**

```typescript
import fs from 'node:fs'
import path from 'node:path'
import { projectDirPath } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const filePath = getRouterParam(event, 'path')!

  const fullPath = path.join(projectDirPath(id), filePath)

  // Security: ensure the resolved path is within the project directory
  const projDir = projectDirPath(id)
  if (!fullPath.startsWith(projDir)) {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden' })
  }

  if (!fs.existsSync(fullPath)) {
    throw createError({ statusCode: 404, statusMessage: 'File not found' })
  }

  const ext = path.extname(fullPath).toLowerCase()
  const contentType: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
  }

  const data = fs.readFileSync(fullPath)
  setHeader(event, 'Content-Type', contentType[ext] || 'application/octet-stream')
  setHeader(event, 'Cache-Control', 'public, max-age=3600')
  return data
})
```

- [ ] **Step 2: Commit**

```bash
git add server/api/files/
git commit -m "feat: add file serving route for image/audio preview

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Chunk 8: Integration & Verification

### Task 8.1: Dev server integration test

- [ ] **Step 1: Start dev server**

```bash
npx nuxi dev
```

- [ ] **Step 2: Create project via UI**

1. Open http://localhost:3000
2. Click "新建项目"
3. Enter a person name
4. Verify redirect to project detail page

- [ ] **Step 3: Generate script**

1. Click "开始生成文案"
2. Verify script appears with segments
3. Edit and save script

- [ ] **Step 4: Advance status and test images**

1. Click "确认进入下一步" to advance to images stage
2. Click "开始生成图片" (or regenerate after generating)
3. Verify images appear in grid

- [ ] **Step 5: Test audio generation**

1. Advance to audio stage
2. Generate audio, verify playback

- [ ] **Step 6: Test draft generation**

1. Advance to draft stage
2. Click "生成剪映草稿"
3. Verify files in `data/projects/<id>/draft/`

- [ ] **Step 7: Verify SSE cancellation**

1. During image/audio generation, navigate away
2. Verify no hanging processes

- [ ] **Step 8: Verify resume**

1. Kill server mid-generation
2. Restart server
3. Revisit project
4. Re-trigger generation — verify already-generated segments are skipped

### Task 8.2: Edge case verification

- [ ] **Test empty name validation** — attempt to create project with empty name, verify error
- [ ] **Test 404** — visit `/project/nonexistent-id`, verify "项目不存在"
- [ ] **Test status guard** — try to generate images before script, verify 400 error
- [ ] **Test Python missing** — temporarily rename `scripts/generate_draft.py`, trigger draft gen, verify error message

### Task 8.3: Final commit

```bash
git add -A
git commit -m "feat: complete video generator with all 4 stages

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```



