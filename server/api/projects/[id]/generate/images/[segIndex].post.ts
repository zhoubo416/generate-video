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
