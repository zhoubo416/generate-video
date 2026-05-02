import { getProject, getScript, saveScript, imagesDir, DEFAULT_STYLE_PROMPT } from '~~/server/utils/projectStore'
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
  const prompts = seg.imagePrompts || []
  const stylePrompt = script.stylePrompt || DEFAULT_STYLE_PROMPT
  const paths: string[] = seg.imagePaths || []
  const imgDir = imagesDir(id)
  await fs.mkdir(imgDir, { recursive: true })

  const results: { imgIndex: number; success: boolean; error?: string }[] = []

  for (let imgIdx = 0; imgIdx < prompts.length; imgIdx++) {
    const prompt = prompts[imgIdx]
    if (!prompt) continue
    try {
      const fullPrompt = stylePrompt ? `${prompt}, ${stylePrompt}` : prompt
      const imageData = await generateImage(fullPrompt)
      const sanitized = seg.title.replace(/[\/:*?"<>|]/g, '_').slice(0, 20)
      const filename = `${String(segIndex).padStart(2, '0')}_${String(imgIdx).padStart(2, '0')}_${sanitized}.png`
      await fs.writeFile(path.join(imgDir, filename), Buffer.from(imageData))
      paths[imgIdx] = `images/${filename}`
      await saveScript(id, script)
      results.push({ imgIndex: imgIdx, success: true })
    } catch (err: any) {
      results.push({ imgIndex: imgIdx, success: false, error: err.message })
    }
  }

  return { success: true, segIndex, results }
})
