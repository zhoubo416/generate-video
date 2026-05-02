# Nine-Act Outline System Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split script generation into two phases: generate a nine-act narrative outline first, let the user review and confirm it, then generate detailed script content.

**Architecture:** Add a new `outline` stage between `new` and `script` in the project pipeline. New `outline.json` data file stores the nine-act structure. New `POST /generate/outline` endpoint generates it via DeepSeek. New `OutlineStage.vue` component lets users review/edit before confirming. Modified `script.post.ts` reads the confirmed outline for higher-quality content generation.

**Tech Stack:** Nuxt 3 (Nitro server + Vue 3), TypeScript, Pinia, DeepSeek API

---

## Chunk 1: Backend — Data layer + Outline generation

### Task 1: Add outline types and store functions to projectStore.ts

**Files:**
- Modify: `server/utils/projectStore.ts:1-12,94,107,130+`

- [ ] **Step 1: Add `'outline'` to Project.status union type**

In `server/utils/projectStore.ts`, line 12, change:
```typescript
status: 'new' | 'script' | 'images' | 'audio' | 'draft' | 'done'
```
to:
```typescript
status: 'new' | 'outline' | 'script' | 'images' | 'audio' | 'draft' | 'done'
```

- [ ] **Step 2: Add `'outline'` to updateProjectStatus order array**

In `server/utils/projectStore.ts`, line 94, change the `order` array to include `'outline'` between `'new'` and `'script'`:
```typescript
const order = ['new', 'outline', 'script', 'images', 'audio', 'draft', 'done']
```

- [ ] **Step 3: Add OutlineAct and ProjectOutline interfaces**

After the existing `ProjectScript` interface (around line 30), add:
```typescript
export interface OutlineAct {
  index: number
  title: string
  narrativeTask: string
  coreTopic: string
  wordCount: number
  historicalAnchor: string
  storytellingFocus: string
  visualPrompt?: string
  nextHook: string
}

export interface ProjectOutline {
  hookType: string
  coreHook: string
  personName: string
  emotionalCurve: string
  coreImagery: string
  totalWordCount: number
  stylePrompt: string
  consistentElements: {
    fixedTitle: string
    personalityKeywords: string[]
   贯穿Imagery: string
    bannedWords: string[]
    narratorPersona: string
    chapterSpecifics: string
  }
  acts: OutlineAct[]
}
```

- [ ] **Step 4: Add outlinePath helper and saveOutline/getOutline functions**

After the `scriptPath` function (around line 37), add:
```typescript
function outlinePath(id: string) { return path.join(projectDir(id), 'outline.json') }
```

After the `saveScript` function (around line 129), add:
```typescript
export async function getOutline(id: string): Promise<ProjectOutline | null> {
  try {
    const raw = await fs.readFile(outlinePath(id), 'utf-8')
    return JSON.parse(raw)
  } catch { return null }
}

export async function saveOutline(id: string, outline: ProjectOutline): Promise<void> {
  await fs.mkdir(projectDir(id), { recursive: true })
  await fs.writeFile(outlinePath(id), JSON.stringify(outline, null, 2))
}
```

- [ ] **Step 5: Verify TypeScript compiles**

Run: `npx nuxi typecheck 2>&1 | head -20`
Expected: no new errors from projectStore.ts

- [ ] **Step 6: Commit**

```bash
git add server/utils/projectStore.ts
git commit -m "feat: add outline types and store functions to projectStore"
```

### Task 2: Add generateNineActOutline to volcengine.ts

**Files:**
- Modify: `server/utils/volcengine.ts:52-71`
- Reference: `struc.md` (nine-act framework)

- [ ] **Step 1: Remove old generateOutline function**

In `server/utils/volcengine.ts`, delete the `generateOutline` function (lines 52-71).

- [ ] **Step 2: Add generateNineActOutline function**

Add after the `getDeepseekModel` function (around line 50):
```typescript
export async function generateNineActOutline(
  personName: string,
  supplementary: string,
  hookType: string,
): Promise<any> {
  const systemPrompt = `你是一个专业的视频文案策划，专注于人物志长视频创作。

请使用"人物志·九幕叙事"结构为目标人物设计完整的分幕纲要。

全篇核心钩子类型：${hookType}

九幕结构模板：
1. 定场钩子 — 不讲出生，直接切入最反常/最戏剧性的瞬间，25秒内制造悬念
2. 前史烙印 — 快速交代童年/青年决定性格的关键事件，解释第一幕伏笔
3. 第一道分水岭 — 人生第一次重大抉择或变故，从此走上某条不归路
4. 巅峰时刻（高光面）— 最辉煌的成就，史料与场景并重
5. 巅峰时刻（阴影面）— 同一时期埋下的隐患、性格缺陷、隐秘暗流
6. 命运转折点 — 全篇高潮，从神坛或深渊推向另一端的关键事件
7. 终局时刻 — 生命最后阶段，需有史料支撑的细节
8. 身后回响 — 死后影响：被神化还是被妖魔化？后世如何评价
9. 定场回响 — 呼应第一幕，从个体升维到时代或人性

风格要求：
- 每幕结尾必须预设一句面向观众的设问钩子
- 每幕指定至少一处需引用的史料或数据来源
- 隔幕标注"临场还原点"——用沉浸式场景描写
- 口语化讲述风格（老高与小茉式），保持庄重感

输出严格JSON格式，不要额外文字：
{
  "hookType": "${hookType}",
  "coreHook": "全篇一句话钩子",
  "personName": "${personName}",
  "emotionalCurve": "情绪曲线预设描述",
  "coreImagery": "贯穿全篇的核心意象",
  "totalWordCount": 8000,
  "stylePrompt": "",
  "consistentElements": {
    "fixedTitle": "统一称谓",
    "personalityKeywords": ["关键词1", "关键词2"],
    "贯穿Imagery": "与coreImagery相同",
    "bannedWords": ["禁用词1"],
    "narratorPersona": "讲述者人设描述",
    "chapterSpecifics": "各幕专属细节要求"
  },
  "acts": [
    {
      "index": 1,
      "title": "幕标题",
      "narrativeTask": "叙事任务",
      "coreTopic": "核心议题",
      "wordCount": 800,
      "historicalAnchor": "史料锚点",
      "storytellingFocus": "讲述重点",
      "nextHook": "下幕钩子设问"
    }
  ]
}`

  const userPrompt = `请为 ${personName} 设计九幕叙事纲要，确保总字数达到8000-10000字。${supplementary ? `补充要求：${supplementary}` : ''}`

  return await _callDeepSeek(systemPrompt, userPrompt)
}
```

- [ ] **Step 3: Add generateActContent function for nine-act content generation**

Add after `generateNineActOutline`:
```typescript
export async function generateActContent(
  act: { index: number; title: string; narrativeTask: string; coreTopic: string;
         wordCount: number; historicalAnchor: string; storytellingFocus: string;
         visualPrompt?: string; nextHook: string },
  outline: { hookType: string; coreHook: string; personName: string;
             emotionalCurve: string; coreImagery: string;
             consistentElements: any; stylePrompt: string },
  previousActEnding?: string,
): Promise<any> {
  const systemPrompt = `你是"老高与小茉"式口播文案撰写人。文案风格要求：
- 口语化、像朋友聊天，使用"咱们""你想啊""为什么呢""没想到吧"等口吻
- 每段开头用一个钩子或悬念抓住观众
- 叙述要有情绪起伏：铺垫→转折→揭示，像讲故事不是念课本
- 适当加入个人感受
- 语言简洁有力，避免官腔、学术腔、套话

视频画面采用张择端《清明上河图》风格——工笔线描、淡彩设色、散点透视、绢本质感。

按照指定字数生成文案。按30秒口播配一张英文prompt，每张prompt须描述符合人物所处朝代的服饰、建筑、器物。
严格输出JSON，不要额外文字。

JSON格式：
{
  "segments": [
    { "title": "子段标题", "content": "口播文案...", "imagePrompts": ["prompt1", "prompt2", ...] }
  ]
}`

  let userPrompt = `【全篇信息】
核心钩子（${outline.hookType}）：${outline.coreHook}
人物：${outline.personName}
贯穿意象：${outline.coreImagery}
情绪曲线：${outline.emotionalCurve}

【连贯要素】
统一称谓：${outline.consistentElements.fixedTitle}
性格关键词：${outline.consistentElements.personalityKeywords.join('、')}
禁用词：${outline.consistentElements.bannedWords.join('、')}
讲述者人设：${outline.consistentElements.narratorPersona}
专属细节：${outline.consistentElements.chapterSpecifics}

【当前幕次】
第${act.index}幕：${act.title}
叙事任务：${act.narrativeTask}
核心议题：${act.coreTopic}
讲述重点：${act.storytellingFocus}
史料锚点（必须引用）：${act.historicalAnchor}
${act.visualPrompt ? `临场还原点：${act.visualPrompt}` : ''}
目标字数：${act.wordCount}字
下幕钩子（结尾必须植入此设问）：${act.nextHook}`

  if (previousActEnding) {
    userPrompt += `\n\n【前情提要】${previousActEnding}`
  }

  userPrompt += `\n\n请用老高与小茉的风格撰写本幕口播文案。`

  return await _callDeepSeek(systemPrompt, userPrompt)
}
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx nuxi typecheck 2>&1 | head -20`
Expected: no new errors

- [ ] **Step 5: Commit**

```bash
git add server/utils/volcengine.ts
git commit -m "feat: add nine-act outline and content generation functions"
```

### Task 3: Create outline generation endpoint

**Files:**
- Create: `server/api/projects/[id]/generate/outline.post.ts`

- [ ] **Step 1: Create outline.post.ts**

```typescript
import { getProject, saveOutline } from '~~/server/utils/projectStore'
import { generateNineActOutline } from '~~/server/utils/volcengine'
import { updateProjectStatus } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const project = await getProject(id)
  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  }

  const body = await readBody(event)
  const hookType = body?.hookType || '撕裂型'

  try {
    const outline = await generateNineActOutline(project.name, project.supplementary, hookType)

    // Ensure consistentElements.贯穿Imagery matches coreImagery
    if (!outline.consistentElements) {
      outline.consistentElements = {
        fixedTitle: outline.personName || project.name,
        personalityKeywords: [],
        '贯穿Imagery': outline.coreImagery || '',
        bannedWords: [],
        narratorPersona: '',
        chapterSpecifics: '',
      }
    }
    if (!outline.consistentElements['贯穿Imagery']) {
      outline.consistentElements['贯穿Imagery'] = outline.coreImagery || ''
    }
    if (!Array.isArray(outline.consistentElements.personalityKeywords)) {
      outline.consistentElements.personalityKeywords = []
    }
    if (!Array.isArray(outline.consistentElements.bannedWords)) {
      outline.consistentElements.bannedWords = []
    }

    await saveOutline(id, outline)
    await updateProjectStatus(id, 'outline')

    return { success: true, data: outline }
  } catch (err: any) {
    throw createError({ statusCode: 500, statusMessage: err.message || 'Outline generation failed' })
  }
})
```

- [ ] **Step 2: Commit**

```bash
git add server/api/projects/[id]/generate/outline.post.ts
git commit -m "feat: add outline generation API endpoint"
```

### Task 4: Create outline update endpoint and modify index.get.ts + status.put.ts

**Files:**
- Create: `server/api/projects/[id]/outline.put.ts`
- Modify: `server/api/projects/[id]/index.get.ts:1-11`
- Modify: `server/api/projects/[id]/status.put.ts:3`

- [ ] **Step 1: Create outline.put.ts**

```typescript
import { saveOutline } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const body = await readBody(event)

  if (!body || !body.acts) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid outline data' })
  }

  await saveOutline(id, body)
  return { success: true, data: body }
})
```

- [ ] **Step 2: Modify index.get.ts to return outline**

Change the import line to:
```typescript
import { getProject, getScript, getOutline } from '~~/server/utils/projectStore'
```

Change the response to:
```typescript
const script = await getScript(id)
const outline = await getOutline(id)
return { success: true, data: { project, script, outline } }
```

- [ ] **Step 3: Add 'outline' to validStatuses in status.put.ts**

Change line 3 from:
```typescript
const validStatuses = ['new', 'script', 'images', 'audio', 'draft', 'done']
```
to:
```typescript
const validStatuses = ['new', 'outline', 'script', 'images', 'audio', 'draft', 'done']
```

- [ ] **Step 4: Commit**

```bash
git add server/api/projects/[id]/outline.put.ts server/api/projects/[id]/index.get.ts server/api/projects/[id]/status.put.ts
git commit -m "feat: add outline update endpoint, include outline in project GET, add outline to valid statuses"
```

---

## Chunk 2: Backend — Script generation with outline context

### Task 5: Modify script.post.ts to use nine-act outline

**Files:**
- Modify: `server/api/projects/[id]/generate/script.post.ts`

- [ ] **Step 1: Rewrite script.post.ts to use outline when available**

Replace the content of `server/api/projects/[id]/generate/script.post.ts` with:
```typescript
import { getProject, saveScript, getOutline } from '~~/server/utils/projectStore'
import { generateActContent, generateChapter, generateNineActOutline } from '~~/server/utils/volcengine'
import type { ProjectScript } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const project = await getProject(id)
  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  }

  const outline = await getOutline(id)

  try {
    const allSegments: any[] = []
    let segIndex = 0

    if (outline && outline.acts && outline.acts.length > 0) {
      // Nine-act generation path
      let previousEnding: string | undefined

      for (const act of outline.acts) {
        try {
          const result = await generateActContent(act, outline, previousEnding)
          const newSegs = (result.segments || []).filter((s: any) => (s.content || '').trim())
          for (const seg of newSegs) {
            allSegments.push({
              index: segIndex++,
              title: seg.title || '',
              content: seg.content || '',
              charCount: (seg.content || '').length,
              imagePrompts: Array.isArray(seg.imagePrompts) ? seg.imagePrompts : [],
              imagePaths: [] as string[],
              audioPath: '',
              audioDuration: 0,
            })
          }
          // Save last segment content for continuity in next act
          if (newSegs.length > 0) {
            const lastSeg = newSegs[newSegs.length - 1]
            previousEnding = `${act.title} 结尾：${(lastSeg.content || '').slice(-200)}`
          }
        } catch (actErr: any) {
          console.error(`Act ${act.index} generation failed:`, actErr.message)
          // Continue with remaining acts; partial results preserved
        }
      }
    } else {
      // Legacy fallback: safety net for projects without outline.json
      // Generates a simple outline on the fly, then chapters
      const simpleOutline = await generateNineActOutline(project.name, project.supplementary, '撕裂型')
      const chapters = (simpleOutline.acts || []).map((a: any) => ({
        title: a.title,
        summary: a.coreTopic,
      }))

      const coveredList: string[] = []

      for (let ci = 0; ci < chapters.length; ci++) {
        try {
          const coveredTopics = coveredList.length > 0
            ? coveredList.map((c, i) => `${i + 1}. ${c}`).join('；')
            : undefined
          const chapterResult = await generateChapter(chapters[ci], coveredTopics)
          const newSegs = (chapterResult.segments || []).filter((s: any) => (s.content || '').trim())
          for (const seg of newSegs) {
            allSegments.push({
              index: segIndex++,
              title: seg.title || '',
              content: seg.content || '',
              charCount: (seg.content || '').length,
              imagePrompts: Array.isArray(seg.imagePrompts) ? seg.imagePrompts : [],
              imagePaths: [] as string[],
              audioPath: '',
              audioDuration: 0,
            })
          }
          coveredList.push(`${chapters[ci].title}：${chapters[ci].summary}`)
        } catch (chapErr: any) {
          console.error(`Chapter ${ci} generation failed:`, chapErr.message)
        }
      }
    }

    // Add intro segment at the beginning
    const personName = outline?.personName || project.name
    const introText = (project.intro || '').replace(/\{name\}/g, personName) || `大家好，这里是云深不知史，今天我们来讲述${personName}`
    const introDefaultPrompt = outline?.stylePrompt
      ? [`Ancient Chinese scroll painting opening scene, ${outline.stylePrompt}, misty mountains at dawn, golden sunlight`]
      : ['Ancient Chinese scroll painting opening scene, misty mountains at dawn, golden sunlight breaking through clouds, traditional gongbi style, silk scroll texture']
    const introSeg = {
      index: 0,
      title: '开场',
      content: introText,
      charCount: 0,
      imagePrompts: introDefaultPrompt,
      imagePaths: [] as string[],
      audioPath: '',
      audioDuration: 0,
    }
    introSeg.charCount = introSeg.content.length

    // Add outro segment at the end
    const outroText = project.outro || '今天的视频就到这里，欢迎点赞收藏我们下次再见'
    const outroDefaultPrompt = outline?.stylePrompt
      ? [`Ancient Chinese scroll painting closing scene, ${outline.stylePrompt}, sunset over serene mountains, ink wash clouds`]
      : ['Ancient Chinese scroll painting closing scene, sunset over serene mountains, ink wash clouds, calligraphy brush resting on an inkstone, traditional gongbi style']
    const outroSeg = {
      index: 0,
      title: '结尾',
      content: outroText,
      charCount: 0,
      imagePrompts: outroDefaultPrompt,
      imagePaths: [] as string[],
      audioPath: '',
      audioDuration: 0,
    }
    outroSeg.charCount = outroSeg.content.length

    // Insert intro at front, outro at back, re-index
    allSegments.unshift(introSeg)
    allSegments.push(outroSeg)
    allSegments.forEach((s, i) => { s.index = i })

    const script: ProjectScript = {
      personName,
      stylePrompt: outline?.stylePrompt || '',
      segments: allSegments,
    }

    await saveScript(id, script)
    return { success: true, data: script }
  } catch (err: any) {
    throw createError({ statusCode: 500, statusMessage: err.message || 'Script generation failed' })
  }
})
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx nuxi typecheck 2>&1 | head -20`
Expected: no new errors

- [ ] **Step 3: Commit**

```bash
git add server/api/projects/[id]/generate/script.post.ts
git commit -m "feat: use nine-act outline for script generation when available"
```

---

## Chunk 3: Frontend — Store, API, StageTabs, OutlineStage, and page

### Task 6: Update frontend API and store

**Files:**
- Modify: `app/utils/api.ts:1-63`
- Modify: `app/stores/project.ts:1-194`

- [ ] **Step 1: Add API methods to api.ts**

In `app/utils/api.ts`, add after `generateScript` (line 46):
```typescript
generateOutline: (id: string, hookType: string) =>
  request<any>(`/projects/${id}/generate/outline`, {
    method: 'POST',
    body: JSON.stringify({ hookType }),
  }),

updateOutline: (id: string, outline: any) =>
  request(`/projects/${id}/outline`, {
    method: 'PUT',
    body: JSON.stringify(outline),
  }),
```

- [ ] **Step 2: Update the store in project.ts**

In `app/stores/project.ts`:

a. Add `'outline'` to the `Project` interface (line 16):
```typescript
status: 'new' | 'outline' | 'script' | 'images' | 'audio' | 'draft' | 'done'
```

b. Add `outlineData` ref after `stylePrompt` ref (around line 31):
```typescript
const outline = ref<any>(null)
```

c. In `fetchProject`, read outline data (after `stylePrompt.value = ...` line 45):
```typescript
outline.value = res.data.outline || null
```

d. Add `generateOutline` function after `cancelSSE` (around line 63):
```typescript
async function generateOutline(hookType: string) {
  if (!project.value) return
  const { api } = await import('~/utils/api')
  const res = await api.generateOutline(project.value.id, hookType)
  if (res.success && res.data) {
    outline.value = res.data
    project.value!.status = 'outline'
  }
  return res
}
```

e. Add `updateOutline` function:
```typescript
async function updateOutline(data: any) {
  if (!project.value) return false
  const { api } = await import('~/utils/api')
  const res = await api.updateOutline(project.value.id, data)
  if (res.success) {
    outline.value = data
  }
  return res.success
}
```

f. Add `'outline'` to `stageOrder` (line 178):
```typescript
const stageOrder = ['new', 'outline', 'script', 'images', 'audio', 'draft', 'done'] as const
```

g. Add `'outline'` to `canAdvance` computed (after the `script` check):

In `canAdvance`, add after the `script` check:
```typescript
if (project.value.status === 'outline') return outline.value !== null
```

h. Add outline to the return object:
```typescript
return {
  project, segments, stylePrompt, outline, loading, imgProgress,
  fetchProject, updateStatus, generateImages, generateAudio,
  regenerateImage, regenerateAudio, cancelSSE,
  generateOutline, updateOutline,
  currentStage, stageOrder, canAdvance,
}
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx nuxi typecheck 2>&1 | head -20`
Expected: no new errors

- [ ] **Step 4: Commit**

```bash
git add app/utils/api.ts app/stores/project.ts
git commit -m "feat: add outline API methods and store state"
```

### Task 7: Update StageTabs.vue with outline label

**Files:**
- Modify: `app/components/StageTabs.vue:5`

- [ ] **Step 1: Add outline label**

In `app/components/StageTabs.vue`, line 5, change:
```typescript
new: '准备', script: '文案', images: '图片', audio: '音频', draft: '草稿', done: '完成',
```
to:
```typescript
new: '准备', outline: '纲要', script: '文案', images: '图片', audio: '音频', draft: '草稿', done: '完成',
```

- [ ] **Step 2: Commit**

```bash
git add app/components/StageTabs.vue
git commit -m "feat: add outline stage label to StageTabs"
```

### Task 8: Create OutlineStage.vue component

**Files:**
- Create: `app/components/OutlineStage.vue`

- [ ] **Step 1: Create OutlineStage.vue**

```vue
<script setup lang="ts">
const props = defineProps<{ outline: any; projectId: string }>()
const emit = defineEmits<{ refresh: [] }>()

const editing = ref(false)
const editContent = ref('')
const expandedActs = ref<Set<number>>(new Set())

function toggleAct(index: number) {
  if (expandedActs.value.has(index)) {
    expandedActs.value.delete(index)
  } else {
    expandedActs.value.add(index)
  }
}

function startEdit() {
  editContent.value = JSON.stringify(props.outline, null, 2)
  editing.value = true
}

async function saveEdit() {
  try {
    const parsed = JSON.parse(editContent.value)
    const { useProjectStore } = await import('~/stores/project')
    const store = useProjectStore()
    await store.updateOutline(parsed)
    editing.value = false
    emit('refresh')
  } catch (e: any) {
    alert('JSON 格式错误: ' + e.message)
  }
}

const hookTypeLabels: Record<string, string> = {
  '翻案型': '翻案型 — 被钉在耻辱柱上，但真相可能完全相反',
  '撕裂型': '撕裂型 — 一手创造巅峰，又一手毁掉它',
  '谜团型': '谜团型 — 做过一件至今无人能解释的事',
  '代言型': '代言型 — 个人命运是一个时代的浓缩',
}
</script>

<template>
  <div class="space-y-6">
    <div v-if="editing">
      <textarea v-model="editContent" class="w-full h-96 px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg font-mono text-sm focus:outline-none focus:border-blue-500" />
      <button class="mt-2 text-sm text-blue-400 hover:text-blue-300 transition-colors" @click="saveEdit">保存</button>
    </div>

    <template v-else>
      <!-- Section 1: Core Settings -->
      <div class="bg-gray-900 rounded-xl border border-gray-800 p-6">
        <h3 class="font-semibold mb-4">全篇核心设定</h3>
        <div class="grid grid-cols-2 gap-4">
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">钩子类型</div>
            <div class="text-sm">{{ hookTypeLabels[outline.hookType] || outline.hookType }}</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">贯穿意象</div>
            <div class="text-sm">{{ outline.coreImagery }}</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3 col-span-2">
            <div class="text-xs text-gray-500 mb-1">一句话钩子</div>
            <div class="text-sm text-gray-200">{{ outline.coreHook }}</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3 col-span-2">
            <div class="text-xs text-gray-500 mb-1">情绪曲线</div>
            <div class="text-sm text-gray-300">{{ outline.emotionalCurve }}</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">预估总字数</div>
            <div class="text-sm">{{ outline.totalWordCount?.toLocaleString() }} 字</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">画风</div>
            <div class="text-sm text-gray-400 truncate">{{ outline.stylePrompt || '默认' }}</div>
          </div>
        </div>
      </div>

      <!-- Section 2: Consistency Checklist -->
      <div class="bg-gray-900 rounded-xl border border-gray-800 p-6" v-if="outline.consistentElements">
        <h3 class="font-semibold mb-4">人物连贯要素</h3>
        <div class="grid grid-cols-2 gap-4">
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">固定称谓</div>
            <div class="text-sm">{{ outline.consistentElements.fixedTitle }}</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">讲述者人设</div>
            <div class="text-sm text-gray-300">{{ outline.consistentElements.narratorPersona }}</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">贯穿意象</div>
            <div class="text-sm">{{ outline.consistentElements['贯穿Imagery'] }}</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">性格关键词</div>
            <div class="flex flex-wrap gap-1 mt-1">
              <span v-for="kw in outline.consistentElements.personalityKeywords" :key="kw" class="px-2 py-0.5 bg-blue-900/50 text-blue-300 rounded text-xs">{{ kw }}</span>
            </div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3 col-span-2">
            <div class="text-xs text-gray-500 mb-1">口语禁区</div>
            <div class="flex flex-wrap gap-1 mt-1">
              <span v-for="w in outline.consistentElements.bannedWords" :key="w" class="px-2 py-0.5 bg-red-900/50 text-red-300 rounded text-xs">{{ w }}</span>
            </div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3 col-span-2">
            <div class="text-xs text-gray-500 mb-1">专属细节要求</div>
            <div class="text-sm text-gray-300">{{ outline.consistentElements.chapterSpecifics }}</div>
          </div>
        </div>
      </div>

      <!-- Section 3: Nine-Act Cards -->
      <div class="bg-gray-900 rounded-xl border border-gray-800 p-6">
        <h3 class="font-semibold mb-4">九幕纲要</h3>
        <div class="space-y-3">
          <div v-for="act in outline.acts" :key="act.index" class="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
            <button class="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-gray-750 transition-colors" @click="toggleAct(act.index)">
              <span class="text-blue-400 font-mono text-sm">0{{ act.index }}</span>
              <span class="font-medium flex-1">{{ act.title }}</span>
              <span class="text-xs text-gray-500 truncate max-w-48">{{ act.coreTopic }}</span>
              <span class="text-gray-500 text-xs">{{ expandedActs.has(act.index) ? '收起' : '展开' }}</span>
            </button>
            <div v-if="expandedActs.has(act.index)" class="px-4 pb-4 space-y-3 border-t border-gray-700 pt-3">
              <div>
                <div class="text-xs text-gray-500 mb-1">叙事任务</div>
                <div class="text-sm text-gray-300">{{ act.narrativeTask }}</div>
              </div>
              <div>
                <div class="text-xs text-gray-500 mb-1">核心议题</div>
                <div class="text-sm text-gray-200">{{ act.coreTopic }}</div>
              </div>
              <div>
                <div class="text-xs text-gray-500 mb-1">讲述重点</div>
                <div class="text-sm text-gray-300 whitespace-pre-wrap">{{ act.storytellingFocus }}</div>
              </div>
              <div>
                <div class="text-xs text-gray-500 mb-1">史料锚点</div>
                <div class="text-sm text-yellow-400/80">{{ act.historicalAnchor }}</div>
              </div>
              <div v-if="act.visualPrompt">
                <div class="text-xs text-gray-500 mb-1">临场还原点</div>
                <div class="text-sm text-purple-400/80">{{ act.visualPrompt }}</div>
              </div>
              <div>
                <div class="text-xs text-gray-500 mb-1">下幕钩子</div>
                <div class="text-sm text-blue-400/80">{{ act.nextHook }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- Bottom Bar -->
    <div class="flex gap-3">
      <button class="px-4 py-2 border border-gray-700 hover:border-gray-500 rounded-lg text-gray-300 transition-colors text-sm" @click="editing ? saveEdit() : startEdit()">
        {{ editing ? '保存 JSON' : '编辑 JSON' }}
      </button>
    </div>
  </div>
</template>
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx nuxi typecheck 2>&1 | head -20`
Expected: no new errors

- [ ] **Step 3: Commit**

```bash
git add app/components/OutlineStage.vue
git commit -m "feat: add OutlineStage component for nine-act outline review"
```

### Task 9: Update project page for outline stage

**Files:**
- Modify: `app/pages/project/[id].vue:1-167`

- [ ] **Step 1: Update project page logic**

In `app/pages/project/[id].vue`:

a. Add `generateOutline` function after `generateScript` (around line 32):
```typescript
async function generateOutline() {
  generating.value = true
  error.value = ''
  try {
    await store.generateOutline(hookType.value)
    // store updates outline and project status internally
  } catch (e: any) {
    error.value = e.message
  } finally {
    generating.value = false
  }
}
```

b. Add `hookType` ref near other refs:
```typescript
const hookType = ref('撕裂型')
```

c. Update `advance()` stageMap:
```typescript
const stageMap: Record<string, string> = {
  new: 'outline', outline: 'script', script: 'images', images: 'audio', audio: 'draft', draft: 'done',
}
```

d. Update `redoStage()`:
```typescript
async function redoStage() {
  switch (currentStage.value) {
    case 'new': await generateOutline(); break
    case 'outline': await generateOutline(); break
    case 'script': await generateScript(); break
    case 'images': await generateImages(); break
    case 'audio': await generateAudio(); break
    case 'draft': await generateDraft(); break
  }
}
```

- [ ] **Step 2: Update template for new and outline stages**

Replace the `currentStage === 'new'` block with:
```vue
<div v-if="currentStage === 'new'" class="bg-gray-900 rounded-xl border border-gray-800 p-8 text-center">
  <p class="text-gray-400 mb-4">选择钩子类型，点击按钮生成九幕叙事纲要</p>
  <div class="flex justify-center gap-3 mb-4">
    <button v-for="ht in ['翻案型', '撕裂型', '谜团型', '代言型']" :key="ht"
      class="px-3 py-1.5 rounded-lg text-sm transition-colors"
      :class="hookType === ht ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'"
      @click="hookType = ht"
    >{{ ht }}</button>
  </div>
  <button
    class="px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-xl font-medium transition-colors disabled:opacity-50"
    :disabled="generating" @click="generateOutline"
  >
    {{ generating ? '生成中...' : '开始生成纲要' }}
  </button>
</div>
```

Add after `ScriptStage` block for outline:
```vue
<OutlineStage v-if="currentStage === 'outline'" :outline="store.outline" :project-id="project.id" @refresh="store.fetchProject(project.id)" />
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx nuxi typecheck 2>&1 | head -20`
Expected: no new errors

- [ ] **Step 4: Commit**

```bash
git add app/pages/project/[id].vue
git commit -m "feat: add outline stage to project page with hook-type selector"
```

---

## Chunk 4: Verify end-to-end

### Task 10: Build and verify

**Files:** none (verification only)

- [ ] **Step 1: Full type check**

Run: `npx nuxi typecheck`
Expected: no errors

- [ ] **Step 2: Build check**

Run: `npx nuxi build 2>&1 | tail -10`
Expected: build succeeds with no errors

- [ ] **Step 3: Runtime smoke test (dev server)**

Run: `timeout 10 npx nuxi dev 2>&1 | head -30 || true`
Expected: Nitro dev server starts without errors, no route conflicts

- [ ] **Step 4: Commit any remaining changes**

```bash
git status --porcelain
```
If output is non-empty:
```bash
git add -A
git commit -m "chore: final verification fixes for nine-act outline system"
```
If clean: "No remaining changes needed."
