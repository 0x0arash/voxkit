import { VoiceError, voiceError, type VoiceAdapter } from '@voxkit/core'
import type { Language } from './languages.js'
import type { StartOptions, AudioSource, TranscribeOptions, Config } from 'tinyasr-web'

export { languages, type Language } from './languages.js'

export interface TinyOptions extends StartOptions {
  language: Language
  beam?: number
  instant?: boolean
}

export function tinyasr({ language, beam = 0, instant = false, ...capture }: TinyOptions): VoiceAdapter {
  return {
    async cached() {
      return (await import('tinyasr-web')).isDownloaded(language)
    },
    async download(signal, report) {
      const runtime = await import('tinyasr-web')
      signal.throwIfAborted()
      await runtime.preload(language, { signal, onProgress: p => report(p.progress) })
    },
    async open(events) {
      const runtime = await import('tinyasr-web')
      events.signal.throwIfAborted()
      const mic = await runtime.createRecognizer({ lang: language, signal: events.signal, beam, instant })
        .catch(reason => { throw voiceError(reason, 'model-download-failed') })
      let input: MediaStream | undefined
      const ended = () => events.error(new VoiceError('device-disconnected', 'Microphone disconnected'))
      let text = ''
      const off = [
        mic.on('partial', words => events.partial(runtime.wordsToText(words), words)),
        mic.on('final', words => {
          if (!words.length) return
          if (text && !words[0]?.join && !text.endsWith('\n')) text += ' '
          text += runtime.wordsToText(words)
          events.final(text, words)
        }),
        mic.on('error', events.error),
      ]
      return {
        async start() {
          if (!events.stream && !capture.stream && !globalThis.navigator?.mediaDevices?.getUserMedia)
            throw new VoiceError('unsupported-browser', 'Microphone access requires HTTPS or localhost')
          input = events.stream ?? capture.stream?.clone() ?? await navigator.mediaDevices.getUserMedia({
            audio: events.microphone ?? capture.microphone ?? true,
          }).catch(reason => { throw voiceError(reason, 'microphone-unavailable') })
          events.signal.throwIfAborted()
          for (const track of input.getAudioTracks()) track.addEventListener('ended', ended)
          await mic.start({ ...capture, stream: input })
        },
        setPaused(paused) {
          for (const track of input?.getAudioTracks() ?? []) track.enabled = !paused
        },
        async stop() {
          try { await mic.stop() }
          finally {
            for (const unsubscribe of off) unsubscribe()
            for (const track of input?.getTracks() ?? []) {
              track.removeEventListener('ended', ended)
              if (!events.stream) track.stop()
            }
          }
        },
      }
    },
  }
}

export async function transcribe(source: AudioSource,
  { language, ...options }: Omit<TranscribeOptions, 'lang'> & { language: Language }) {
  return (await import('tinyasr-web')).transcribe(source, { ...options, lang: language })
}

/** Shared runtime configuration. Call before starting any TinyASR clients. */
export async function configureTinyASR(config: Config) {
  (await import('tinyasr-web')).configure(config)
}

/** Global operations. Stop all TinyASR clients first. */
export async function releaseTinyASR() {
  (await import('tinyasr-web')).dispose()
}

export async function clearTinyASRCache() {
  const runtime = await import('tinyasr-web')
  runtime.dispose()
  await runtime.clearCache()
}
