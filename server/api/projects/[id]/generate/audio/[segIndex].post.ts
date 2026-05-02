import { getProject, getScript, updateSegment, audioDir } from '~~/server/utils/projectStore'
import { generateSpeech } from '~~/server/utils/volcengine'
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

  if (!(seg.content || '').trim()) {
    return { success: false, error: 'Segment content is empty' }
  }

  try {
    const audioData = await generateSpeech(seg.content)
    const sanitized = seg.title.replace(/[\/:*?"<>|]/g, '_').slice(0, 30)
    const filename = `audio/${String(segIndex).padStart(2, '0')}_${sanitized}.mp3`
    const audDir = audioDir(id)
    await fs.mkdir(audDir, { recursive: true })
    await fs.writeFile(path.join(audDir, `${String(segIndex).padStart(2, '0')}_${sanitized}.mp3`), Buffer.from(audioData))

    const estimatedDuration = seg.charCount / 4
    await updateSegment(id, segIndex, { audioPath: filename, audioDuration: estimatedDuration })
    return { success: true, segIndex }
  } catch (err: any) {
    return { success: false, error: err.message }
  }
})
