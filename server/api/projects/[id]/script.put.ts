import { getProject, saveScript, getScript } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const project = await getProject(id)
  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  }

  const body = await readBody(event)
  if (!body?.segments || !Array.isArray(body.segments)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid script format' })
  }

  // Merge with existing segments to preserve generated fields
  const existing = await getScript(id)
  const existingMap = new Map((existing?.segments || []).map(s => [s.index, s]))

  const merged = body.segments.map((seg: any, idx: number) => {
    const segIndex = seg.index ?? idx
    const prev = existingMap.get(segIndex)
    return {
      index: segIndex,
      title: seg.title || '',
      content: seg.content || '',
      charCount: (seg.content || '').length,
      imagePrompts: Array.isArray(seg.imagePrompts) ? seg.imagePrompts
        : prev?.imagePrompts || [],
      imagePaths: prev?.imagePaths || [],
      audioPath: prev?.audioPath || '',
      audioDuration: prev?.audioDuration || 0,
    }
  })

  await saveScript(id, { personName: body.personName, stylePrompt: existing?.stylePrompt || '', segments: merged })
  return { success: true, data: null }
})
