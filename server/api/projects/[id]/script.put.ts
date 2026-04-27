import { getProject, saveScript } from '~~/server/utils/projectStore'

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

  await saveScript(id, { personName: body.personName, segments: body.segments })
  return { success: true, data: null }
})
