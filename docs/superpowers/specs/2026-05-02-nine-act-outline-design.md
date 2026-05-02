# Nine-Act Outline System: Design Spec

## Summary

Replace the current one-shot script generation (outline + content all at once) with a two-phase flow: generate a nine-act narrative outline first, let the user review and confirm it, then generate detailed script content from the confirmed outline.

Reference: `struc.md` — a nine-act narrative framework for biographical long-form video scripts, inspired by Hollywood story structure, "老高与小茉" hook-driven storytelling, and documentary-level historical rigor.

## Motivation

**Current problems:**
- Outline and content generated together; if the outline is bad, all content is wasted (API cost + time)
- No user review step between structure planning and content writing
- LLM improvises narrative structure arbitrarily; no guarantee of dramatic tension
- No mechanism for maintaining consistency (tone, imagery, naming) across segments
- No hook mechanism at act boundaries for viewer retention

**Demo validation:** `demo.md` (韩非子) proved the nine-act system produces significantly higher quality output compared to the current flat chapter approach.

## Design

### Data Model

New file: `data/projects/{id}/outline.json`

```typescript
interface OutlineAct {
  index: number                 // 1-9
  title: string                 // act title
  narrativeTask: string         // narrative purpose
  coreTopic: string             // what to cover
  wordCount: number             // target word count
  historicalAnchor: string      // required historical source
  storytellingFocus: string     // key storytelling points
  visualPrompt?: string         // scene reconstruction prompt
  nextHook: string              // cliffhanger question for next act
}

interface ProjectOutline {
  hookType: string              // 翻案型 | 撕裂型 | 谜团型 | 代言型
  coreHook: string              // one-sentence hook for the entire piece
  personName: string
  emotionalCurve: string        // pre-planned emotional arc
  coreImagery: string            //贯穿 imagery (e.g. "笔与毒药")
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

### Project Status Flow

```
new → outline → script → images → audio → draft → done
```

New `outline` stage inserted between `new` and `script`. In `updateProjectStatus`, add `outline` to the stage order array. Migration: existing projects at `new` or `script` stage remain valid; `canAdvance` for `new` now checks for `outline.json` existence.

### API Endpoints

**`POST /api/projects/[id]/generate/outline`**

Generates the nine-act outline. Single LLM call, synchronous. System prompt encodes the full nine-act framework from `struc.md`. Returns `ProjectOutline`. Stores to `outline.json`. Status advances to `outline`.

**`POST /api/projects/[id]/generate/script`** (modified)

Reads `outline.json` as context. For each act, constructs a prompt that includes: full consistentElements, current act data, previous act ending (continuity). 9 sequential LLM calls then merge + intro/outro segments. Status advances to `script`.

### Backend Files

- `server/utils/volcengine.ts` — add `generateNineActOutline()` and modify `generateChapter()` to accept outline context
- `server/utils/projectStore.ts` — add `saveOutline()`, `getOutline()`, update stage order
- `server/api/projects/[id]/generate/outline.post.ts` — new endpoint
- `server/api/projects/[id]/generate/script.post.ts` — modify to read outline

### Frontend

- `app/components/OutlineStage.vue` — new component, three sections:
  1. Core settings cards (hookType, coreHook, emotionalCurve, coreImagery, totalWordCount)
  2. Consistency checklist (tags/lists)
  3. Nine-act collapsible cards (collapsed: index + title + coreTopic; expanded: full details)
  4. Bottom bar: "Edit JSON" + "Confirm Outline, Generate Script"
- `app/pages/project/[id].vue` — add `outline` stage rendering, generate buttons
- `app/stores/project.ts` — add outline data + fetch logic
- `app/utils/api.ts` — add `generateOutline()` method
