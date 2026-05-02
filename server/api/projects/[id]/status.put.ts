import { updateProjectStatus } from '~~/server/utils/projectStore'

const validStatuses = ['new', 'outline', 'script', 'images', 'audio', 'draft', 'done']

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const body = await readBody(event)

  if (!validStatuses.includes(body?.status)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid status' })
  }

  const project = await updateProjectStatus(id, body.status)
  if (!project) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Status must advance one step forward in order',
    })
  }

  return { success: true, data: project }
})
