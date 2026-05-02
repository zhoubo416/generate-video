import { getProject, getScript, saveScript, imagesDir, DEFAULT_STYLE_PROMPT } from '~~/server/utils/projectStore'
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

  const script = await getScript(id)
  if (!script) {
    throw createError({ statusCode: 400, statusMessage: 'No script found' })
  }

  const { send } = createSSEStream(event)
  const imgDir = imagesDir(id)
  await fs.mkdir(imgDir, { recursive: true })

  let totalDone = 0
  let totalSkipped = 0
  let totalFailed = 0

  const stylePrompt = script.stylePrompt || DEFAULT_STYLE_PROMPT

  for (const seg of script.segments) {
    const prompts = seg.imagePrompts || []
    const paths = seg.imagePaths || []

    for (let imgIdx = 0; imgIdx < prompts.length; imgIdx++) {
      const key = `${seg.index}_${imgIdx}`

      // Skip if this image already exists
      if (paths[imgIdx]) {
        totalSkipped++
        continue
      }

      send('progress', { key, segIndex: seg.index, imgIndex: imgIdx, status: 'processing' })

      try {
        const imgPrompt = prompts[imgIdx]
        if (!imgPrompt) { totalFailed++; continue }
        const fullPrompt = stylePrompt ? `${imgPrompt}, ${stylePrompt}` : imgPrompt
        const imageData = await generateImage(fullPrompt)
        const sanitized = seg.title.replace(/[\/:*?"<>|]/g, '_').slice(0, 20)
        const filename = `${String(seg.index).padStart(2, '0')}_${String(imgIdx).padStart(2, '0')}_${sanitized}.png`
        const filePath = path.join(imgDir, filename)
        await fs.writeFile(filePath, Buffer.from(imageData))

        paths[imgIdx] = `images/${filename}`
        await saveScript(id, script)
        totalDone++
        send('progress', { key, segIndex: seg.index, imgIndex: imgIdx, status: 'done' })
      } catch (err: any) {
        totalFailed++
        send('progress', { key, segIndex: seg.index, imgIndex: imgIdx, status: 'error', error: err.message })
      }
    }
  }

  send('complete', { finished: true, totalDone, totalSkipped, totalFailed })
  event.node.res.end()
})
