import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'

const server = await createServer({ configFile: false, server: { host: '127.0.0.1' } })
await server.listen()
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', args: [
    '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required',
  ] })
  const page = await browser.newPage()
  await page.goto(server.resolvedUrls.local[0] + 'scripts/smoke.html')
  const result = await page.evaluate(async () => {
    const { createMicrophone, getVoiceCapabilities, withMicrophone } = await import('/packages/microphone/dist/index.js')
    const { createVoice } = await import('/packages/core/dist/index.js')
    const devices = navigator.mediaDevices
    const capture = devices.getUserMedia.bind(devices)
    const sources = []
    devices.getUserMedia = async constraints => {
      const stream = await capture(constraints)
      sources.push(stream.getAudioTracks()[0])
      return stream
    }
    const mic = createMicrophone({ autoGainControl: false })
    const off = mic.subscribe(() => {})
    const [a, b] = await Promise.all([mic.acquire(), mic.acquire()])
    const shared = sources.length === 1
    a.setPaused(true)
    const independent = !a.stream.getAudioTracks()[0].enabled && b.stream.getAudioTracks()[0].enabled && sources[0].enabled
    a.release()
    await mic.refresh()
    const id = mic.getSnapshot().devices[0].deviceId
    const stable = b.stream.id
    await mic.select(id)
    const switched = sources.length === 2 && sources[0].readyState === 'ended' && b.stream.id === stable && b.stream.active
    const failed = await mic.select('missing-test-device').catch(error => error.code)
    const preserved = mic.getSnapshot().selected === id && sources[1].readyState === 'live'
    const client = createVoice(withMicrophone(mic, {
      async cached() { return true }, async download() {},
      async open({ stream }) {
        if (!stream.active) throw Error('Missing stream')
        return { async start() {}, async stop() {} }
      },
    }))
    await client.start()
    b.release()
    await client.pause()
    const muted = !sources[1].enabled
    await client.resume()
    sources[1].dispatchEvent(new Event('ended'))
    await client.stop()
    const disconnected = client.getSnapshot().error?.code
    const released = !mic.getSnapshot().active && sources.every(t => t.readyState === 'ended')
    off()
    mic.dispose()
    return { supported: getVoiceCapabilities().microphone, shared, independent, switched, failed, preserved, muted, disconnected, released }
  })
  assert.deepEqual(result, { supported: true, shared: true, independent: true, switched: true, failed: 'microphone-unavailable',
    preserved: true, muted: true, disconnected: 'device-disconnected', released: true })
  console.log('Shared capture, switching, pause and disconnect verified')
} finally {
  await browser?.close()
  await server.close()
}
