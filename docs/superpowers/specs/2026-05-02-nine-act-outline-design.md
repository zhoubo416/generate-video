# Nine-Act Outline System: Design Spec

## Summary

Replace the current one-shot script generation (outline + content all at once) with a two-phase flow: generate a nine-act narrative outline first, let the user review and confirm it, then generate detailed script content from the confirmed outline.

Reference: `struc.md` — a nine-act narrative framework for biographical long-form video scripts.

## Motivation

- Outline and content generated together; if the outline is bad, all content is wasted (API cost + time)
- No user review step between structure planning and content writing
- LLM improvises narrative structure arbitrarily; no guarantee of dramatic tension
- No mechanism for maintaining consistency (tone, imagery, naming) across segments
- No hook mechanism at act boundaries for viewer retention

Demo (`demo.md` 韩非子) validated the nine-act approach produces significantly higher quality output.

## Data Model

New file: `data/projects/{id}/outline.json`

```typescript
interface OutlineAct {
  index: number
  title: string                 // 幕标题 (e.g. "定场钩子")
  narrativeTask: string         // 叙事任务
  coreTopic: string             // 核心议题
  wordCount: number             // 目标字数
  historicalAnchor: string      // 史料锚点
  storytellingFocus: string     // 讲述重点
  visualPrompt?: string         // 临场还原点 (optional)
  nextHook: string              // 下幕钩子
}

interface ProjectOutline {
  hookType: string              // 翻案型 | 撕裂型 | 谜团型 | 代言型
  coreHook: string              // 全篇一句话钩子
  personName: string
  emotionalCurve: string
  coreImagery: string           // 贯穿意象 (e.g. "笔与毒药")
  totalWordCount: number
  stylePrompt: string

  consistentElements: {
    fixedTitle: string
    personalityKeywords: string[]
   贯穿Imagery: string          // same value as top-level coreImagery; duplicated for prompt injection convenience
    bannedWords: string[]
    narratorPersona: string
    chapterSpecifics: string
  }

  acts: OutlineAct[]
}
```

Note: `consistentElements.贯穿Imagery` duplicates `coreImagery`. The top-level field is for UI display; the nested field is for direct prompt injection during per-act generation.

## Project Status Flow

```
new → outline → script → images → audio → draft → done
```

### All locations that need the new status

1. **`server/utils/projectStore.ts` line 12** — `Project.status` union type: add `'outline'`
2. **`server/utils/projectStore.ts` line 94** — `updateProjectStatus` order array: insert `'outline'` between `'new'` and `'script'`
3. **`app/stores/project.ts` line 16** — `Project.status` union type: add `'outline'`
4. **`app/stores/project.ts` line 178** — `stageOrder` array: insert `'outline'` between `'new'` and `'script'`
5. **`server/api/projects/[id]/status.put.ts` line 3** — validStatuses array: add `'outline'`
6. **`app/components/StageTabs.vue` line 5** — labels record: add outline label

### Stage transition changes in `project/[id].vue`

- `advance()` stageMap: `new` maps to `outline` (was `script`); `outline` maps to `script`
- `redoStage()`: case `'new'` and `'outline'` both call `generateOutline()`
- Template: `currentStage === 'new'` shows a hook-type selector (dropdown: 翻案型/撕裂型/谜团型/代言型, default 撕裂型) + "开始生成纲要" button that calls `generateOutline(hookType)`; add `currentStage === 'outline'` block rendering `OutlineStage` + advance/redo buttons
- `canAdvance` for `new`: no check needed (just having the project is enough); for `outline`: check `outlineData !== null` in Pinia store (outline fetched from server, not filesystem)

### Backward compatibility

- `GET /api/projects/[id]` returns `{ project, script, outline }` where `outline` is `null` for legacy projects (same pattern as `script` being `null` for `new` projects)
- `POST /generate/script` (modified): if `outline` exists, use nine-act generation; if not, fall back to the existing direct generation flow. This keeps legacy projects functional
- `GET /api/projects/[id]` reads `outline.json` if it exists, returns `null` otherwise

## API Endpoints

### `POST /api/projects/[id]/generate/outline`

New endpoint. Generates the nine-act outline. Single LLM call to DeepSeek. Stores to `outline.json`. Advances status to `outline`.

**Prompt construction:** The system prompt uses a condensed version of `struc.md`'s nine-act structure (~2000 chars), not the full 4500-char document. It includes:
- The four hook types and the selected type
- The nine-act template with act names, narrative tasks, and required fields
- Style requirements (old-gao hooks, historical anchors, scene reconstruction)
- Output format: strict JSON matching the `ProjectOutline` type

User prompt: `为 {personName} 设计九幕叙事纲要。{supplementary}`

**Error handling:** API errors, malformed JSON, missing required fields — all throw 500 with descriptive message. No partial data saved.

### `PUT /api/projects/[id]/outline`

New endpoint. Accepts a `ProjectOutline` JSON body, validates it, writes to `outline.json`. Used by the "Edit JSON" button in `OutlineStage.vue`. Returns `{ success: true, data: outline }`.

### `POST /api/projects/[id]/generate/script` (modified)

Reads `outline.json` as context. Two code paths:
- **Has outline:** Nine-act generation — iterate `outline.acts`, prompt each with `consistentElements + act data + previous act ending`. Then merge + add intro/outro segments.
- **No outline (legacy):** Safety net. Call `generateChapter()` in a loop with topic prompts constructed directly from `project.name` and `project.supplementary`. Each call requests a self-contained chapter; the `coveredTopics` list prevents repetition. This path should rarely trigger — normally all projects have an outline before script generation.

**Error handling:** If any act fails mid-generation, the error is logged and generation continues with remaining acts. Partial results (all successfully generated segments) are preserved and returned. Failed acts leave gaps; user can regenerate the entire script to retry.

### `GET /api/projects/[id]` (modified)

Response shape: `{ project: Project, script: ProjectScript | null, outline: ProjectOutline | null }`

## Backend Changes

### `server/utils/volcengine.ts`

- **Add** `generateNineActOutline(personName, supplementary, hookType)` — `hookType` is required (user selects one of the four types before generation). Calls DeepSeek, returns `ProjectOutline`. System prompt encodes condensed nine-act framework.
- **Remove** old `generateOutline()` — no longer needed. Legacy projects without an outline file go through the same nine-act outline generation (user is prompted to generate outline first before script content).
- **Keep** old `generateChapter(chapter, coveredTopics?)` — used by the legacy fallback path in `script.post.ts` for projects that somehow reach script stage without an outline.
- **Add** `generateActContent(act: OutlineAct, outline: ProjectOutline, previousActEnding?: string)` — new function for nine-act content generation. Constructs prompt from the full outline context + previous act ending for continuity.

### `server/utils/projectStore.ts`

- Add `saveOutline(id, outline)` — writes `outline.json`
- Add `getOutline(id)` — reads `outline.json`, returns `ProjectOutline | null`
- Add `'outline'` to `Project.status` union and `updateProjectStatus` order array

### New file: `server/api/projects/[id]/generate/outline.post.ts`

### New file: `server/api/projects/[id]/outline.put.ts`

### Modified: `server/api/projects/[id]/generate/script.post.ts`

- Check for `outline.json` existence
- Branch: nine-act generation vs legacy fallback
- Collect `coveredList` from previously generated acts for continuity

### Modified: `server/api/projects/[id]/index.get.ts`

- Include `outline` in response via `getOutline(id)`

### Modified: `server/api/projects/[id]/status.put.ts`

- Add `'outline'` to validStatuses

## Frontend Changes

### New: `app/components/OutlineStage.vue`

Three sections + bottom bar:
1. **Core settings cards** — hookType, coreHook, emotionalCurve, coreImagery, totalWordCount displayed as labeled cards
2. **Consistency checklist** — fixedTitle, personalityKeywords (tags),贯穿Imagery, bannedWords (tags), narratorPersona displayed compactly
3. **Nine-act cards** — independently togglable (not accordion). Collapsed: act number + title + coreTopic. Expanded: all fields.
4. **Bottom bar** — "Edit JSON" button (opens textarea like ScriptStage) + "确认纲要，生成文案" primary button

Props: `outline: ProjectOutline; projectId: string`
Emits: `refresh`

### Modified: `app/pages/project/[id].vue`

- `advance()`: `new → outline` (was `new → script`); add `outline → script`
- `redoStage()`: case `'new'` and `'outline'` → `generateOutline()`
- Template: `currentStage === 'new'` button calls `generateOutline()`; add `currentStage === 'outline'` block rendering `OutlineStage` + advance/redo buttons
- `generateScript()` function: unchanged name, still calls `api.generateScript()`

### Modified: `app/stores/project.ts`

- Add `outlineData` ref (`ProjectOutline | null`)
- `fetchProject` reads `res.data.outline`
- `generateOutline(hookType)` async function — calls `api.generateOutline(id, hookType)`, updates status and outline
- `currentStage` computed includes `'outline'`
- `stageOrder` includes `'outline'`

### Modified: `app/utils/api.ts`

- Add `generateOutline(id, hookType)` — `POST /api/projects/[id]/generate/outline` with `{ hookType }` body
- Add `updateOutline(id, outline)` — `PUT /api/projects/[id]/outline`

### Modified: `app/components/StageTabs.vue`

- Add label for `outline` stage
