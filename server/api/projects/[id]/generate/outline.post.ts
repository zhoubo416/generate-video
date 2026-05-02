import { getProject, saveOutline } from '~~/server/utils/projectStore'
import { generateNineActOutline } from '~~/server/utils/volcengine'
import { updateProjectStatus } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const project = await getProject(id)
  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  }

  const body = await readBody(event)
  const hookType = body?.hookType || '撕裂型'

  try {
    const outline = await generateNineActOutline(project.name, project.supplementary, hookType)

    // Ensure consistentElements is well-formed
    if (!outline.consistentElements) {
      outline.consistentElements = {
        fixedTitle: outline.personName || project.name,
        personalityKeywords: [],
        '贯穿Imagery': outline.coreImagery || '',
        bannedWords: [],
        narratorPersona: '',
        chapterSpecifics: '',
      }
    }
    if (!outline.consistentElements['贯穿Imagery']) {
      outline.consistentElements['贯穿Imagery'] = outline.coreImagery || ''
    }
    if (!Array.isArray(outline.consistentElements.personalityKeywords)) {
      outline.consistentElements.personalityKeywords = []
    }
    if (!Array.isArray(outline.consistentElements.bannedWords)) {
      outline.consistentElements.bannedWords = []
    }

    await saveOutline(id, outline)
    await updateProjectStatus(id, 'outline')

    return { success: true, data: outline }
  } catch (err: any) {
    throw createError({ statusCode: 500, statusMessage: err.message || 'Outline generation failed' })
  }
})
