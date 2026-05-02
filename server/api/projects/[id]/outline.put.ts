import { saveOutline } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const body = await readBody(event)

  if (!body || !body.acts) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid outline data' })
  }

  await saveOutline(id, body)
  return { success: true, data: body }
})
