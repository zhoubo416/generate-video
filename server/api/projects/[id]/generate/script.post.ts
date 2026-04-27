import { getProject, saveScript } from '~~/server/utils/projectStore'
import { generateScript } from '~~/server/utils/volcengine'
import type { ProjectScript } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const project = await getProject(id)
  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  }

  try {
    const rawResult = await generateScript(project.name, project.supplementary)

    const script: ProjectScript = {
      personName: rawResult.personName || project.name,
      segments: (rawResult.segments || []).map((seg: any, idx: number) => ({
        index: idx,
        title: seg.title || '',
        content: seg.content || '',
        charCount: (seg.content || '').length,
        imagePrompt: seg.imagePrompt || '',
        imagePath: '',
        audioPath: '',
        audioDuration: 0,
      })),
    }

    await saveScript(id, script)
    return { success: true, data: script }
  } catch (err: any) {
    throw createError({ statusCode: 500, statusMessage: err.message || 'Script generation failed' })
  }
})
