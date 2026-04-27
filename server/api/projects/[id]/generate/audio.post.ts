import { getProject, getScript, updateSegment, audioDir } from '~~/server/utils/projectStore'
import { generateSpeech } from '~~/server/utils/volcengine'
import { createSSEStream } from '~~/server/utils/sse'
import fs from 'node:fs/promises'
import path from 'node:path'

// Duration is estimated from character count (Chinese ~4 chars/sec).
// This avoids MP3 parsing overhead and is accurate enough for timeline assembly.

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const project = await getProject(id)
  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  }
  if (project.status !== 'images') {
    throw createError({ statusCode: 400, statusMessage: 'Images must be generated first' })
  }

  const script = await getScript(id)
  if (!script) {
    throw createError({ statusCode: 400, statusMessage: 'No script found' })
  }

  const { send } = createSSEStream(event)
  const audDir = audioDir(id)
  await fs.mkdir(audDir, { recursive: true })

  let totalDone = 0
  let totalFailed = 0

  for (const seg of script.segments) {
    if (seg.audioPath) {
      totalDone++
      continue
    }

    send('progress', { segIndex: seg.index, status: 'processing' })

    try {
      const audioData = await generateSpeech(seg.content)
      const sanitized = seg.title.replace(/[\/:*?"<>|]/g, '_').slice(0, 30)
      const filename = `audio/${String(seg.index).padStart(2, '0')}_${sanitized}.mp3`
      const filePath = path.join(audDir, `${String(seg.index).padStart(2, '0')}_${sanitized}.mp3`)
      await fs.writeFile(filePath, Buffer.from(audioData))

      const estimatedDuration = seg.charCount / 4

      await updateSegment(id, seg.index, { audioPath: filename, audioDuration: estimatedDuration })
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
