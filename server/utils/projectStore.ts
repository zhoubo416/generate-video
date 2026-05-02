import fs from 'node:fs/promises'
import path from 'node:path'

const DATA_ROOT = path.resolve(process.cwd(), 'data/projects')

export interface Project {
  id: string
  name: string
  supplementary: string
  intro: string
  outro: string
  status: 'new' | 'outline' | 'script' | 'images' | 'audio' | 'draft' | 'done'
  createdAt: string
}

export interface ScriptSegment {
  index: number
  title: string
  content: string
  charCount: number
  imagePrompts: string[]
  imagePaths: string[]
  audioPath: string
  audioDuration: number
}

export interface ProjectScript {
  personName: string
  stylePrompt: string
  segments: ScriptSegment[]
}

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

export const DEFAULT_STYLE_PROMPT = 'traditional Chinese gongbi painting style, Zhang Zeduan Along the River During Qingming Festival aesthetic, fine linework, light ink wash colors, panoramic composition, silk scroll texture, ancient Chinese scroll painting, subtle earth tones, historically accurate period clothing and architecture, handscroll format, flat perspective'

function projectDir(id: string) { return path.join(DATA_ROOT, id) }
function projectPath(id: string) { return path.join(projectDir(id), 'project.json') }
function scriptPath(id: string) { return path.join(projectDir(id), 'script.json') }
function outlinePath(id: string) { return path.join(projectDir(id), 'outline.json') }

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
    const p = JSON.parse(raw)
    // Migrate old projects without intro/outro
    if (!p.intro) p.intro = `大家好，这里是云深不知史，今天我们来讲述${p.name}`
    if (!p.outro) p.outro = '今天的视频就到这里，欢迎点赞收藏我们下次再见'
    return p
  } catch { return null }
}

export async function createProject(
  name: string, supplementary: string,
  intro?: string, outro?: string,
): Promise<Project> {
  const id = uuidv4()
  const project: Project = {
    id, name, supplementary,
    intro: intro || `大家好，这里是云深不知史，今天我们来讲述${name}`,
    outro: outro || '今天的视频就到这里，欢迎点赞收藏我们下次再见',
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

  const order = ['new', 'outline', 'script', 'images', 'audio', 'draft', 'done']
  const currentIdx = order.indexOf(project.status)
  const targetIdx = order.indexOf(status)

  if (targetIdx <= currentIdx || targetIdx > currentIdx + 1) {
    return null
  }

  project.status = status
  await fs.writeFile(projectPath(id), JSON.stringify(project, null, 2))
  return project
}

export async function getScript(id: string): Promise<ProjectScript | null> {
  try {
    const raw = await fs.readFile(scriptPath(id), 'utf-8')
    const script = JSON.parse(raw)
    // Migrate old single-value format to array format
    for (const seg of script.segments || []) {
      if (!Array.isArray(seg.imagePrompts)) {
        seg.imagePrompts = seg.imagePrompt ? [seg.imagePrompt] : []
        delete seg.imagePrompt
      }
      if (!Array.isArray(seg.imagePaths)) {
        seg.imagePaths = seg.imagePath ? [seg.imagePath] : []
        delete seg.imagePath
      }
    }
    return script
  } catch { return null }
}

export async function saveScript(id: string, script: ProjectScript): Promise<void> {
  await fs.mkdir(projectDir(id), { recursive: true })
  await fs.writeFile(scriptPath(id), JSON.stringify(script, null, 2))
}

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
