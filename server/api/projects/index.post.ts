import { createProject } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  if (!body?.name || typeof body.name !== 'string' || !body.name.trim()) {
    throw createError({ statusCode: 400, statusMessage: 'Name is required' })
  }

  const project = await createProject(body.name.trim(), body.supplementary?.trim() || '')
  return { success: true, data: project }
})
