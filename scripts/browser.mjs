import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'

const spark = process.argv.includes('--spark')
const server = await createServer({
  configFile: false,
  optimizeDeps: { exclude: ['tinyasr-web'] },
  server: { host: '127.0.0.1', port: 5173 },
})
await server.listen()
let browser
try {
  browser = await chromium.launch({channel: process.env.CHANNEL || 'chrome', args: ['--disable-extensions', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']})
  const page = await browser.newPage()
  if (spark) {
    // Some download managers replace browser .bin requests with HTTP 204.
    // Serve the exact local asset via Playwright's HTTP client in that case.
    await page.route('**/spark-en.tzf.bin', async route => {
      const response = await route.fetch()
      assert.equal(response.status(), 200)
      await route.fulfill({ response })
    })
  }
  const requests = []
  page.on('request', r => requests.push(r.url()))

  await page.goto(server.resolvedUrls.local[0] + 'scripts/smoke.html')
  await page.evaluate(async instant => {
    const { createVoice } = await import('/packages/voxkit/dist/index.js')
    const { tinyasr } = await import('/packages/voxkit/dist/tinyasr.js')
    window.voice = createVoice(tinyasr({ language: 'en', instant }))
  }, spark)
  assert(!requests.some(url => url.includes('tinyasr-web')))
  const states = await page.evaluate(async () => {
    const voice = window.voice
    const states = []
    voice.subscribe(() => states.push(voice.getSnapshot().status))
    await voice.start().catch(e=>{throw Error(String(e.cause??e))})
    await new Promise(resolve => setTimeout(resolve, 650))
    await voice.stop()
    const { releaseTinyASR } = await import('/packages/voxkit/dist/tinyasr.js')
    await releaseTinyASR()
    return states
  })
  assert(states.includes('listening') && states.at(-1) === 'idle')
  assert(requests.some(url => url.endsWith('.wasm')))
  if (spark) assert(requests.some(url => url.endsWith('spark-en.tzf.bin')))
  console.log(spark ? 'English Spark' : 'English full', 'synthetic microphone:', states)
} finally {
  await browser?.close()
  await server.close()
}
