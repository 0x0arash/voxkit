import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'

const server = await createServer({ configFile: false, server: { host: '127.0.0.1' } })
await server.listen()
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] })
  const page = await browser.newPage()
  const url = server.resolvedUrls.local[0]
  await page.route('**/*', route => route.request().url().startsWith(url) ? route.continue() : route.abort())
  await page.goto(url + 'scripts/smoke.html')
  const result = await page.evaluate(async () => {
    const { webRTCActivity } = await import('/packages/webrtc/dist/index.js')
    const { createVoiceActivity } = await import('/packages/activity/dist/index.js')
    const context = new AudioContext()
    const output = context.createMediaStreamDestination()
    const tone = context.createOscillator()
    tone.connect(output)
    const activity = createVoiceActivity(webRTCActivity({ stream: output.stream, mode: 0 }),
      { minSpeechMs: 20, silenceMs: 60, levelIntervalMs: 20 })
    let peak = 0
    activity.subscribe(() => { peak = Math.max(peak, activity.getSnapshot().level) })
    await activity.start()
    tone.start()
    tone.stop(context.currentTime + 0.4)
    // On a cold browser start the audio worklet can attach late.
    const deadline = performance.now() + 5000
    while (!activity.getSnapshot().segment && performance.now() < deadline)
      await new Promise(resolve => setTimeout(resolve, 50))
    const segment = activity.getSnapshot().segment
    await activity.stop()
    const track = output.stream.getAudioTracks()[0]
    const live = track.readyState === 'live'
    track.stop()
    await context.close()
    return { peak, segment, live }
  })
  console.log(result)
  assert(result.live && result.peak > 0 && result.segment)
} finally {
  await browser?.close()
  await server.close()
}
