import fs from 'node:fs'
import path from 'node:path'
import { projectDirPath } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const filePath = getRouterParam(event, 'path')!

  const fullPath = path.join(projectDirPath(id), filePath)

  const projDir = projectDirPath(id)
  if (!fullPath.startsWith(projDir)) {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden' })
  }

  if (!fs.existsSync(fullPath)) {
    throw createError({ statusCode: 404, statusMessage: 'File not found' })
  }

  const ext = path.extname(fullPath).toLowerCase()
  const contentType: Record<string, string> = {
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
  }

  const data = fs.readFileSync(fullPath)
  setHeader(event, 'Content-Type', contentType[ext] || 'application/octet-stream')
  setHeader(event, 'Cache-Control', 'public, max-age=3600')
  return data
})
