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
