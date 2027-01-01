import type { ActivityAdapter, ActivityFrame } from '@voxkit/activity'
import { asError } from '@voxkit/core/store'

export type VadMode = 0 | 1 | 2 | 3

/** 20 ms mono frames at 16 kHz. Reuse one classifier per stream. */
export async function createWebRTCDetector(mode: VadMode = 2) {
  const { default: build } = await import('@ozymandiasthegreat/vad')
  const Detector = await build()
  const detector = new Detector(mode, 16000)
  const pcm = new Int16Array(320)
  return {
    process(samples: Float32Array): ActivityFrame {
      if (samples.length !== pcm.length) throw new RangeError('Expected 320 mono samples')
      let sum = 0
      for (let i = 0; i < pcm.length; i++) {
        const sample = Math.max(-1, Math.min(1, samples[i]!))
        pcm[i] = sample * 32767
        sum += sample * sample
      }
      const result = detector.processFrame(pcm)
      if (result < 0) throw new Error('WebRTC VAD failed to classify frame')
      return { voice: result === 1, level: Math.sqrt(sum / pcm.length), duration: 20 }
    },
    dispose: () => detector.destroy(),
  }
}

const processor = `
class VoxkitFrames extends AudioWorkletProcessor {
  buffer = new Float32Array(320)
  index = 0
  process(inputs) {
    const samples = inputs[0][0]
    if (samples) for (let i = 0; i < samples.length; i++) {
      this.buffer[this.index++] = samples[i]
      if (this.index === 320) {
        this.port.postMessage(this.buffer)
        this.index = 0
      }
    }
    return true
  }
}
registerProcessor('voxkit-frames', VoxkitFrames)`

export function webRTCActivity(options: {
  stream?: MediaStream
  microphone?: MediaTrackConstraints
  mode?: VadMode
} = {}): ActivityAdapter {
  return {
    async open({ frame, error, signal }) {
      const context = new AudioContext({ sampleRate: 16000 })
      let stream = options.stream
      let node: AudioWorkletNode | undefined
      let detector: Awaited<ReturnType<typeof createWebRTCDetector>> | undefined
      const lost = () => error(new Error('Audio track ended'))
      async function close() {
        node?.port.close()
        node?.disconnect()
        for (const track of stream?.getAudioTracks() ?? []) {
          track.removeEventListener('ended', lost)
          if (!options.stream) track.stop()
        }
        detector?.dispose()
        if (context.state !== 'closed') await context.close()
      }
      try {
        const cancelResume = () => { void context.close().catch(() => {}) }
        const url = URL.createObjectURL(new Blob([processor], { type: 'text/javascript' }))
        try {
          signal.addEventListener('abort', cancelResume, { once: true })
          await Promise.all([context.resume(), context.audioWorklet.addModule(url)])
        } finally {
          signal.removeEventListener('abort', cancelResume)
          URL.revokeObjectURL(url)
        }
        signal.throwIfAborted()
        detector = await createWebRTCDetector(options.mode)
        signal.throwIfAborted()
        stream ??= await navigator.mediaDevices.getUserMedia({ audio: options.microphone ?? true })
        signal.throwIfAborted()
        const source = context.createMediaStreamSource(stream)
        for (const track of stream.getAudioTracks()) {
          if (track.readyState === 'ended') throw new Error('Audio track ended')
          track.addEventListener('ended', lost)
        }
        node = new AudioWorkletNode(context, 'voxkit-frames', {
          channelCount: 1, channelCountMode: 'explicit', numberOfOutputs: 0,
        })
        node.onprocessorerror = () => error(new Error('Activity worklet failed'))
        node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
          if (signal.aborted) return
          try { frame(detector!.process(data)) } catch (reason) { error(asError(reason)) }
        }
        source.connect(node)
        return close
      } catch (reason) {
        await close()
        throw reason
      }
    },
  }
}
