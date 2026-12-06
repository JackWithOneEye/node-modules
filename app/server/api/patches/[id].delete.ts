import { unlink } from 'fs/promises'

export default defineEventHandler(async (event) => {
  const { filePath } = patchFile(event)
  try {
    await unlink(filePath)
    return { success: true }
  }
  catch {
    throw createError({ statusCode: 404, statusMessage: 'Patch not found' })
  }
})
