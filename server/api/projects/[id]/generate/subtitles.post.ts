import { getScript } from '~~/server/utils/projectStore'
import fs from 'node:fs/promises'
import path from 'node:path'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const script = await getScript(id)
  if (!script) {
    throw createError({ statusCode: 404, statusMessage: 'Script not found' })
  }

  // Split content into sentences, allocating time proportionally by char count
  const srtLines: string[] = []
  let index = 1
  let currentTime = 0 // seconds

  for (const seg of script.segments) {
    const content = seg.content || ''
    const duration = seg.audioDuration || estimateDuration(content.length)

    // Split by Chinese sentence-ending punctuation, keeping the punctuation with the sentence
    const rawSentences = content.split(/(?<=[。！？；\n])/g).filter(s => s.trim())

    if (rawSentences.length === 0) continue

    // Calculate total chars for proportional timing
    const totalChars = rawSentences.reduce((sum, s) => sum + s.length, 0)
    if (totalChars === 0) continue

    for (const sentence of rawSentences) {
      const trimmed = sentence.trim()
      if (!trimmed) continue
      // 1-2 char punctuation-only fragments get merged with previous sentence
      if (trimmed.length <= 2 && /^[。！？；，、\s]+$/.test(trimmed)) continue

      // Proportional duration for this sentence
      const sentenceDuration = (trimmed.length / totalChars) * duration

      const start = formatSrtTime(currentTime)
      const end = formatSrtTime(currentTime + sentenceDuration)

      // Clean up: remove newlines within a sentence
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

  // Write to project dir
  const { projectDirPath } = await import('~~/server/utils/projectStore')
  const dir = projectDirPath(id)
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, 'subtitles.srt'), srtContent)

  return { success: true, data: { content: srtContent } }
})

function estimateDuration(charCount: number): number {
  // ~4 chars per second for Chinese TTS
  return Math.max(charCount / 4, 1)
}

function formatSrtTime(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.floor(seconds % 60)
  const ms = Math.round((seconds % 1) * 1000)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`
}
