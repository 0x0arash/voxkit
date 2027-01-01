import type { Voice } from '@voxkit/core'
import { interaction, type Interaction } from '@voxkit/core/interaction'

export interface VoiceSearchOptions {
  onSearch(query: string, signal: AbortSignal): void
  onPreview?(query: string, signal: AbortSignal): void
  debounce?: number
}

export function createVoiceSearch(client: Voice, options: VoiceSearchOptions): Interaction {
  let request: AbortController | undefined
  const control = interaction(client, () => {
    request?.abort()
    let timer: ReturnType<typeof setTimeout> | undefined
    let last = ''
    let committed = ''
    let preview: AbortController | undefined
    function cancelPreview() {
      clearTimeout(timer)
      preview?.abort()
    }
    return {
      close: cancelPreview,
      update({ text, partial, status }) {
        if (status === 'stopping') cancelPreview()
        const query = [text, partial].filter(Boolean).join(' ').trim()
        if (text && text !== committed) {
          committed = text
          cancelPreview()
          request?.abort()
          request = new AbortController()
          options.onSearch(text, request.signal)
        }
        if (query === last) return
        last = query
        cancelPreview()
        if (partial && status === 'listening' && options.onPreview) {
          request?.abort()
          timer = setTimeout(() => {
            preview = new AbortController()
            options.onPreview?.(query, preview.signal)
          }, options.debounce ?? 200)
        }
      },
    }
  })
  return { ...control, dispose() { request?.abort(); return control.dispose() } }
}
