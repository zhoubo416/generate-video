import { listProjects } from '~~/server/utils/projectStore'

export default defineEventHandler(async () => {
  const projects = await listProjects()
  return { success: true, data: projects }
})
