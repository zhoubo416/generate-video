import { generateDraft, checkPythonEnv } from '~~/server/utils/draftGenerator'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!

  const pyAvailable = await checkPythonEnv()
  if (!pyAvailable) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Python 3 / pyJianYingDraft is not available. Install: pip install pyJianYingDraft',
    })
  }

  const result = await generateDraft(id)
  if (!result.success) {
    throw createError({ statusCode: 500, statusMessage: result.error || 'Draft generation failed' })
  }

  return { success: true, data: { draftPath: result.draftPath } }
})
