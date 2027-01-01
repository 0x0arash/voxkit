import type { Voice } from '@voxkit/core'
import { interaction, type Interaction } from '@voxkit/core/interaction'

export interface Selection {
  value: string
  start: number
  end: number
}

export interface VoiceInputOptions {
  read(): Selection
  write(selection: Selection): void
  mode?: 'insert' | 'append' | 'replace'
}

export function insertSpeech(field: Selection, text: string): Selection {
  const { value, start, end } = field
  const caret = start + text.length
  return { value: value.slice(0, start) + text + value.slice(end), start: caret, end: caret }
}

export function createVoiceInput(client: Voice, options: VoiceInputOptions): Interaction {
  return interaction(client, () => {
    const { mode = 'insert', read, write } = options
    let first = true
    return {
      update(_, delta) {
        if (!delta) return
        const field = { ...read() }
        const length = field.value.length
        if (mode === 'append') {
          field.start = field.end = length
          if (first && length && !/\s$/u.test(field.value)) delta = ' ' + delta
        } else if (mode === 'replace' && first) {
          field.start = 0
          field.end = length
        }
        first = false
        write(insertSpeech(field, delta))
      },
    }
  })
}

/** Bind a native text control. Supply onValue for controlled React fields. */
export function textField(
  get: () => HTMLInputElement | HTMLTextAreaElement | null,
  onValue?: (value: string) => void,
): VoiceInputOptions {
  return {
    read() {
      const el = get()
      if (!el || el.selectionStart === null || el.selectionEnd === null)
        throw new Error('Expected a mounted text control supporting selection')
      return { value: el.value, start: el.selectionStart, end: el.selectionEnd }
    },
    write({ value, start, end }) {
      const el = get()
      if (!el || el.disabled || el.readOnly) return
      el.value = value
      el.setSelectionRange(start, end)
      if (onValue) onValue(value)
      else el.dispatchEvent(new Event('input', { bubbles: true }))
    },
  }
}
