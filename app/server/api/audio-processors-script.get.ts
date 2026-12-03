import { readFile, stat } from 'fs/promises'
import { promisify } from 'util'
import { gzip } from 'zlib'

const gzipAsync = promisify(gzip)

// The editor waits for this ~600 kB script before it renders, and gzip cuts it
// to about a third. Compress once per build of the file (keyed by its mtime).
let cached: { mtimeMs: number, raw: Buffer, gzipped: Buffer } | undefined

export default defineEventHandler(async (event) => {
  const file = `${process.env.AUDIO_PROCESSORS_OUTPUT_FILE}`
  const { mtimeMs } = await stat(file)
  if (cached?.mtimeMs !== mtimeMs) {
    const raw = await readFile(file)
    cached = { mtimeMs, raw, gzipped: await gzipAsync(raw) }
  }
  setResponseHeader(event, 'content-type', 'text/javascript')
  setResponseHeader(event, 'vary', 'accept-encoding')
  if (/\bgzip\b/.test(getRequestHeader(event, 'accept-encoding') ?? '')) {
    setResponseHeader(event, 'content-encoding', 'gzip')
    return cached.gzipped
  }
  return cached.raw
})
