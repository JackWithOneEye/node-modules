import { join } from 'path'
import type { H3Event } from 'h3'

export interface PatchBody {
  name: string
  nodes: Record<string, unknown>[]
  edges: Record<string, unknown>[]
  viewport?: Record<string, unknown>
}

export function patchesDir() {
  return join(process.env.DATA_STORE_DIRECTORY!, 'patches')
}

/** The `id` router param (400 "Missing id" without one) and that patch's file. */
export function patchFile(event: H3Event) {
  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Missing id' })
  }
  return { id, filePath: join(patchesDir(), `${id}.json`) }
}
