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
