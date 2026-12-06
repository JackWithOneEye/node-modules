import { readFile } from 'fs/promises'

export default defineEventHandler(async (event) => {
  const { filePath } = patchFile(event)
  try {
    const raw = await readFile(filePath, 'utf8')
    return JSON.parse(raw)
  }
  catch {
    throw createError({ statusCode: 404, statusMessage: 'Patch not found' })
  }
})
