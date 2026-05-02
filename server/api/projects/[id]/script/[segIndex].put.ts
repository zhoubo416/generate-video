import { updateSegment } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const segIndex = parseInt(getRouterParam(event, 'segIndex')!, 10)
  const body = await readBody(event)

  if (isNaN(segIndex) || !body) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid segment index or body' })
  }

  const script = await updateSegment(id, segIndex, body)
  if (!script) {
    throw createError({ statusCode: 404, statusMessage: 'Segment not found' })
  }

  return { success: true, data: script }
})
