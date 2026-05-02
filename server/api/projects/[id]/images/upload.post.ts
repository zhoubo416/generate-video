import { getScript, updateSegment, ensureDir, imagesDir } from '~~/server/utils/projectStore'
import fs from 'node:fs/promises'
import path from 'node:path'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const formData = await readMultipartFormData(event)
  if (!formData) {
    throw createError({ statusCode: 400, statusMessage: 'No file uploaded' })
  }

  const script = await getScript(id)
  if (!script) {
    throw createError({ statusCode: 404, statusMessage: 'Script not found' })
  }

  let segIndex = -1
  let imgIndex = -1
  let fileData: Buffer | null = null
  let fileName = ''

  for (const part of formData) {
    if (part.name === 'segIndex') {
      segIndex = parseInt(part.data.toString(), 10)
    } else if (part.name === 'imgIndex') {
      imgIndex = parseInt(part.data.toString(), 10)
    } else if (part.name === 'file' && part.filename) {
      fileData = part.data
      fileName = part.filename
    }
  }

  if (segIndex < 0 || imgIndex < 0 || !fileData || !fileName) {
    throw createError({ statusCode: 400, statusMessage: 'Missing segIndex, imgIndex, or file' })
  }

  const seg = script.segments[segIndex]
  if (!seg) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid segment index' })
  }

  const ext = path.extname(fileName) || '.png'
  const savedName = `seg${segIndex}_img${imgIndex}_${Date.now()}${ext}`
  const imgDir = imagesDir(id)
  await ensureDir(imgDir)
  await fs.writeFile(path.join(imgDir, savedName), fileData)

  // Update imagePaths
  if (!Array.isArray(seg.imagePaths)) {
    seg.imagePaths = []
  }
  while (seg.imagePaths.length <= imgIndex) {
    seg.imagePaths.push('')
  }
  seg.imagePaths[imgIndex] = `images/${savedName}`

  await updateSegment(id, segIndex, { imagePaths: seg.imagePaths })

  return { success: true, data: { path: `images/${savedName}`, segIndex, imgIndex } }
})
