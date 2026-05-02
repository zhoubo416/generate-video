import { getScript, audioDir } from '~~/server/utils/projectStore'
import fs from 'node:fs/promises'
import path from 'node:path'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const script = await getScript(id)
  if (!script) {
    throw createError({ statusCode: 404, statusMessage: 'Script not found' })
  }

  const { parseFile } = await import('music-metadata')

  // Get actual audio file durations for each segment
  const segDurations: number[] = []
  for (const seg of script.segments) {
    if (seg.audioPath) {
      try {
        const audioFile = path.join(audioDir(id), path.basename(seg.audioPath))
        const meta = await parseFile(audioFile)
        segDurations.push(meta.format.duration || seg.audioDuration || estimateDuration(seg.content?.length || 0))
      } catch {
        segDurations.push(seg.audioDuration || estimateDuration(seg.content?.length || 0))
      }
    } else {
      segDurations.push(seg.audioDuration || estimateDuration(seg.content?.length || 0))
    }
  }

  // Build SRT with actual audio durations
  const srtLines: string[] = []
  let index = 1
  let currentTime = 0

  for (let si = 0; si < script.segments.length; si++) {
    const seg = script.segments[si]
    const content = seg.content || ''
    const duration = segDurations[si]

    if (duration <= 0 || !content.trim()) continue

    // Split by Chinese sentence-ending punctuation
    const rawSentences = content.split(/(?<=[。！？；\n])/g).filter(s => s.trim())
    if (rawSentences.length === 0) continue

    const totalChars = rawSentences.reduce((sum, s) => sum + s.length, 0)
    if (totalChars === 0) continue

    for (const sentence of rawSentences) {
      const trimmed = sentence.trim()
      if (!trimmed) continue
      if (trimmed.length <= 2 && /^[。！？；，、\s]+$/.test(trimmed)) continue

      const sentenceDuration = (trimmed.length / totalChars) * duration
      const start = formatSrtTime(currentTime)
      const end = formatSrtTime(currentTime + sentenceDuration)

      const cleanText = trimmed.replace(/\n+/g, '').trim()
      if (!cleanText) continue

      srtLines.push(`${index}`)
      srtLines.push(`${start} --> ${end}`)
      srtLines.push(cleanText)
      srtLines.push('')

      index++
      currentTime += sentenceDuration
    }
  }

  const srtContent = srtLines.join('\n')

  const { projectDirPath } = await import('~~/server/utils/projectStore')
  const dir = projectDirPath(id)
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, 'subtitles.srt'), srtContent)

  return { success: true, data: { content: srtContent } }
})

function estimateDuration(charCount: number): number {
  return Math.max(charCount / 4, 1)
}

function formatSrtTime(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.floor(seconds % 60)
  const ms = Math.round((seconds % 1) * 1000)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`
}
