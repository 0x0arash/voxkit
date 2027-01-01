import { test, expect } from 'bun:test'
import { createWebRTCDetector } from '../src/webrtc.js'

test('real WebRTC WASM classifies silent and voiced frames locally', async () => {
  const detector = await createWebRTCDetector(0)
  try {
    expect(detector.process(new Float32Array(320))).toEqual({ voice: false, level: 0, duration: 20 })
    expect(() => detector.process(new Float32Array(1))).toThrow(RangeError)
    const tone = Float32Array.from({ length: 320 }, (_, i) => 0.4 * Math.sin(i * 0.12))
    expect(detector.process(tone).voice).toBe(true)
  } finally { detector.dispose() }
})
