import type { Voice } from '@voxkit/core'
import { interaction } from '@voxkit/core/interaction'
import { asError, store } from '@voxkit/core/store'

type Name<T> = Extract<keyof T, string>
type Result<T> = T | Promise<T>

export interface FormAdapter<T extends object> {
  read<K extends Name<T>>(name: K): T[K]
  write<K extends Name<T>>(name: K, value: T[K]): void
  focus?(name: Name<T>): void
  error?(name: Name<T>, message: string | null): void
  /** Check host rules after writing. Omit the name to validate the whole form. */
  validate?(name?: Name<T>): Result<boolean>
}

export interface VoiceField<Value> {
  label?: string
  parse(text: string): Value
  /** Return a message to reject the candidate before writing. */
  validate?(value: Value, signal: AbortSignal): Result<string | undefined>
}

export type VoiceFields<T extends object, K extends Name<T>> = {
  [P in K]: VoiceField<T[P]>
}

export interface VoiceFormState<K extends string> {
  readonly field: K
  readonly pending: boolean
  readonly error: string | null
  readonly confirming: boolean
}

export interface VoiceFormOptions {
  autoAdvance?: boolean
  /** Disable reserved English phrases for literal dictation. */
  commands?: boolean
}

export function createVoiceForm<T extends object, const K extends Name<T>>(
  client: Voice, adapter: FormAdapter<T>, fields: VoiceFields<NoInfer<T>, K>,
  options: VoiceFormOptions = {},
) {
  const names = Object.keys(fields) as K[]
  if (!names.length) throw new Error('Configure at least one voice field')
  const labels = new Map<string, K>()
  for (const name of names) {
    const label = (fields[name].label ?? name).trim().toLowerCase()
    if (!label || labels.has(label)) throw new Error('Expected unique nonempty field labels')
    labels.set(label, name)
  }
  const { update, ...state } = store<VoiceFormState<K>>({
    field: names[0]!, pending: false, confirming: false, error: null,
  })
  let current: AbortController | undefined
  function cancel() {
    current?.abort()
    current = undefined
    update({ pending: false, confirming: false })
  }
  function goTo(field: K) {
    if (!names.includes(field)) throw new Error('Unknown voice field')
    current?.abort()
    current = undefined
    update({ field, pending: false, error: null, confirming: false })
    adapter.focus?.(field)
  }
  function move(offset: number) {
    const target = names[names.indexOf(state.getSnapshot().field) + offset]
    if (target === undefined) return false
    goTo(target)
    return true
  }
  const next = () => move(1)
  const previous = () => move(-1)

  async function check(submit: boolean, text = ''): Promise<boolean> {
    current?.abort()
    const { signal } = current = new AbortController()
    let field = state.getSnapshot().field
    update({ pending: true, error: null, confirming: false })
    try {
      for (const key of submit ? names : [field]) {
        field = key
        const rule = fields[key]
        const value = submit ? adapter.read(key) : rule.parse(text)
        const result = rule.validate?.(value, signal)
        const message = typeof result === 'object' ? await result : result
        if (signal.aborted) return false
        if (message) {
          adapter.error?.(key, message)
          goTo(key)
          update({ error: message })
          return false
        }
        adapter.error?.(key, null)
        if (!submit) adapter.write(key, value)
      }
      const host = adapter.validate?.(submit ? undefined : field)
      const valid = typeof host === 'object' ? await host : host
      if (signal.aborted) return false
      if (valid === false) {
        update({ pending: false, error: 'Form validation failed' })
        return false
      }
      update({ pending: false })
      if (!submit && options.autoAdvance !== false) next()
      return true
    } catch (reason) {
      if (signal.aborted) return false
      const message = asError(reason).message
      update({ field, error: message, pending: false })
      adapter.error?.(field, message)
      return false
    }
  }

  function requestSubmit() {
    if (!state.getSnapshot().pending) update({ confirming: true })
  }
  async function confirmSubmit(submit: () => Result<void>) {
    if (!state.getSnapshot().confirming || !await check(true)) return false
    await submit()
    return true
  }
  let pending: Promise<boolean> | undefined
  function accept(text: string) {
    if (!text.trim()) return Promise.resolve(false)
    pending = check(false, text.trim())
    return pending
  }
  function hear(delta: string) {
    const phrase = delta.trim().toLowerCase().replace(/[.!?]+$/, '')
    if (options.commands !== false) {
      if (phrase === 'next field') return next()
      if (phrase === 'previous field') return previous()
      if (phrase === 'submit form') return requestSubmit()
      if (phrase === 'cancel submission') return cancel()
      if (phrase.startsWith('go to ')) {
        const field = labels.get(phrase.slice(6))
        if (field !== undefined) return goTo(field)
        update({ error: 'Unknown voice field' })
        return
      }
    }
    void accept(delta)
  }
  const control = interaction(client, () => ({
    update(_, delta) { if (delta.trim()) hear(delta) },
  }))
  return {
    ...state, ...control, goTo, next, previous, accept, requestSubmit, confirmSubmit, cancel,
    async stop() { await control.stop(); if (state.getSnapshot().pending) await pending },
    dispose() { cancel(); return control.dispose() },
  }
}
