import { spawn } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import {
  getProject, getScript, projectDirPath,
} from './projectStore'

export async function generateDraft(
  id: string
): Promise<{ success: boolean; draftPath?: string; error?: string }> {
  const project = await getProject(id)
  if (!project) return { success: false, error: 'Project not found' }

  const script = await getScript(id)
  if (!script) return { success: false, error: 'No script found' }

  const projDir = projectDirPath(id)
  const scriptPath = path.join(projDir, 'script.json')
  const imagesPath = path.join(projDir, 'images')
  const audioPath = path.join(projDir, 'audio')

  // Draft name in 剪映 (use person name)
  const config = useRuntimeConfig()
  const draftDir = (config.jianyingDraftDir as string) ||
    path.join(os.homedir(), 'Movies/JianyingPro/User Data/Projects/com.liveditor.draft')
  const draftName = `${project.name}介绍视频`

  const pyScript = path.resolve(process.cwd(), 'scripts/generate_draft.py')

  return new Promise((resolve) => {
    const proc = spawn('python3', [
      pyScript,
      '--script', scriptPath,
      '--images', imagesPath,
      '--audio', audioPath,
      '--output', draftName,
      '--draft-dir', draftDir,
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
