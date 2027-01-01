import type { TimedWord, Voice } from '@voxkit/core'
import { store } from '@voxkit/core/store'

export interface CaptionCue {
  readonly text: string
  readonly start: number
  readonly end: number
  readonly words: readonly TimedWord[]
}

export interface CaptionOptions {
  maxChars?: number
  maxSeconds?: number
  pauseSeconds?: number
}

export function segmentCaptions(words: readonly TimedWord[], {
  maxChars = 42, maxSeconds = 6, pauseSeconds = 0.8,
}: CaptionOptions = {}): CaptionCue[] {
  const cues: CaptionCue[] = []
  let start = 0
  let text = ''
  function flush(end: number) {
    cues.push({ start: words[start]!.start, end: words[end - 1]!.end,
      text, words: words.slice(start, end) })
    text = ''
    start = end
  }
  for (const [i, word] of words.entries()) {
    const prev = words[i - 1]
    const space = !word.join && !text.endsWith('\n')
    if (prev && (word.start - prev.end >= pauseSeconds ||
      word.end - words[start]!.start > maxSeconds ||
      text.length + Number(space) + word.text.length > maxChars ||
      /[.!?。！？؟]$/u.test(text))) flush(i)
    text += (text && space ? ' ' : '') + word.text
  }
  if (words.length) flush(words.length)
  return cues
}

export function captionAt(cues: readonly CaptionCue[], seconds: number) {
  let lo = 0, hi = cues.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (cues[mid]!.start <= seconds) lo = mid + 1
    else hi = mid
  }
  const cue = cues[lo - 1]
  if (cue && seconds < cue.end)
    return { cue, word: cue.words.find(w => w.start <= seconds && seconds < w.end) }
}

function timestamp(time: number, separator: string) {
  const ms = Math.max(0, Math.round(time * 1000))
  const pad = (n: number) => String(Math.floor(n)).padStart(2, '0')
  return pad(ms / 3600000) + ':' + pad(ms / 60000 % 60) + ':' + pad(ms / 1000 % 60)
    + separator + String(ms % 1000).padStart(3, '0')
}

export function exportCaptions(cues: readonly CaptionCue[], format: 'srt' | 'vtt'): string {
  const sep = format === 'vtt' ? '.' : ','
  return (format === 'vtt' ? 'WEBVTT\n\n' : '') + cues.map((cue, i) => {
    const text = cue.text.trim().replace(/\s*\n\s*/g, '\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    return (i + 1) + '\n' + timestamp(cue.start, sep) + ' --> ' + timestamp(cue.end, sep) + '\n' + text + '\n'
  }).join('\n')
}

export interface LiveCaptionOptions extends CaptionOptions {
  /** Cap retained finalized cues for long-running live views. */
  maxCues?: number
}

export interface CaptionState {
  readonly cues: readonly CaptionCue[]
  readonly draft: readonly CaptionCue[]
  readonly partial: string
  readonly text: string
}

/** Passive observer. Connect before capture to retain all committed batches. */
export function createLiveCaptions(client: Voice, options?: LiveCaptionOptions) {
  const limit = options?.maxCues ?? Infinity
  if (limit !== Infinity && (!Number.isSafeInteger(limit) || limit < 1))
    throw new RangeError('maxCues must be a positive integer')
  const empty: CaptionState = { cues: [], draft: [], partial: '', text: '' }
  const { update, ...state } = store(empty)
  let detach: (() => void) | undefined
  let committed = ''
  function sync() {
    const { words, draft, text, partial } = client.getSnapshot()
    const previous = state.getSnapshot()
    if (text === committed && partial === previous.partial && !draft.length && !previous.draft.length) return
    let cues = previous.cues
    if (text !== committed) {
      const batch = segmentCaptions(words, options)
      if (!text.startsWith(committed) || batch.length >= limit) cues = batch.slice(-limit)
      else {
        const skip = cues.length + batch.length - limit
        cues = [...(skip > 0 ? cues.slice(skip) : cues), ...batch]
      }
      committed = text
    }
    update({ cues, draft: segmentCaptions(draft, options), text, partial })
  }
  return {
    ...state,
    connect() {
      detach ??= client.subscribe(sync)
      sync()
    },
    dispose() { detach?.(); detach = undefined },
  }
}
