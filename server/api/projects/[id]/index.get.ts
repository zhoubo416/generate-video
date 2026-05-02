import { getProject, getScript, getOutline } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const project = await getProject(id)
  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  }
  const script = await getScript(id)
  const outline = await getOutline(id)
  return { success: true, data: { project, script, outline } }
})
