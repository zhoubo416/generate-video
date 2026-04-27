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
    return null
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
