'use client'

import { createContext, createElement, useContext, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { createVoiceForm, type FormAdapter, type VoiceFields, type VoiceFormOptions } from '@voxkit/forms'
import type { VoiceActivity, ActivityState } from '@voxkit/activity'
import { createLiveCaptions, type LiveCaptionOptions, type CaptionState } from '@voxkit/captions'
import { createVoiceInput, type VoiceInputOptions } from '@voxkit/input'
import { createVoiceSearch, type VoiceSearchOptions } from '@voxkit/search'
import { createVoiceCommands, type Commands, type CommandParams } from '@voxkit/commands'
import type { Interaction } from '@voxkit/core/interaction'

import type { ReactElement, ReactNode } from 'react'
import type { Microphone } from '@voxkit/microphone'
import { createPushToTalk, type VoiceError, type TalkControl, type Voice, type VoiceState, type ModelState } from '@voxkit/core'

const Context = createContext<Voice | null>(null)

const MicContext = createContext<Microphone | null>(null)

export interface VoiceProviderProps {
  microphone?: Microphone
  client: Voice
  children?: ReactNode
  disposeOnUnmount?: boolean
}

export function VoiceProvider({ client, microphone, children, disposeOnUnmount = true }: VoiceProviderProps): ReactElement {
  useEffect(() => () => {
    if (disposeOnUnmount) void client.dispose().catch(() => {})
  }, [client, disposeOnUnmount])
  return createElement(Context.Provider, { value: client }, microphone
    ? createElement(MicContext.Provider, { value: microphone }, children)
    : children)
}

export function useVoiceClient(): Voice {
  const client = useContext(Context)
  if (!client) throw new Error('Wrap this component in a VoiceProvider')
  return client
}

function identity<T>(value: T) { return value }

function useSnapshot<S, T>(store: {
  subscribe: Voice['subscribe']
  getSnapshot(): S
  getServerSnapshot(): S
}, select: (state: S) => T) {
  return useSyncExternalStore(store.subscribe,
    () => select(store.getSnapshot()),
    () => select(store.getServerSnapshot()))
}

export function useVoice(): VoiceState
export function useVoice<T>(select: (state: VoiceState) => T): T
export function useVoice(select: (state: VoiceState) => unknown = identity) {
  return useSnapshot(useVoiceClient(), select)
}

export function useVoiceModel(): ModelState
export function useVoiceModel<T>(select: (state: ModelState) => T): T
export function useVoiceModel(select: (state: ModelState) => unknown = identity) {
  return useSnapshot(useVoiceClient().model, select)
}

const useCommit = typeof window === 'undefined' ? useEffect : useLayoutEffect

function useLatest<T>(value: T) {
  const ref = useRef(value)
  useCommit(() => { ref.current = value })
  return ref
}

const inactive = () => false

export interface VoiceControl {
  active: boolean
  start(): Promise<void>
  stop(): Promise<void>
}

function useControl(control: Interaction): VoiceControl {
  const client = useVoiceClient()
  const active = useSyncExternalStore(client.subscribe, control.isActive, inactive)
  useEffect(() => () => { void control.dispose().catch(() => {}) }, [control])
  return useMemo(() => ({ active, start: control.start, stop: control.stop }), [active, control])
}

export function useVoiceInput(options: VoiceInputOptions) {
  const client = useVoiceClient()
  const latest = useLatest(options)
  return useControl(useMemo(() => createVoiceInput(client, {
    get mode() { return latest.current.mode ?? 'insert' },
    read: () => latest.current.read(),
    write: next => latest.current.write(next),
  }), [client, latest]))
}

export function useVoiceCommands<const P extends string>(commands: Commands<P>, onMatch?: (pattern: P | undefined) => void) {
  const client = useVoiceClient()
  const latest = useLatest(commands)
  const report = useLatest(onMatch)
  const keys = JSON.stringify(Object.keys(commands))
  return useControl(useMemo(() => {
    const handlers = Object.create(null) as Commands<P>
    for (const key of JSON.parse(keys) as P[]) {
      handlers[key] = (params: CommandParams<P>) => latest.current[key]?.(params)
    }
    return createVoiceCommands(client, handlers, key => report.current?.(key))
  }, [client, keys, latest, report]))
}

export function useVoiceSearch(options: VoiceSearchOptions) {
  const client = useVoiceClient()
  const latest = useLatest(options)
  const preview = !!options.onPreview
  return useControl(useMemo(() => createVoiceSearch(client, {
    get debounce() { return latest.current.debounce ?? 200 },
    onSearch: (query, signal) => latest.current.onSearch(query, signal),
    ...(preview ? { onPreview: (query: string, signal: AbortSignal) => latest.current.onPreview?.(query, signal) } : {}),
  }), [client, latest, preview]))
}

/** The caller owns the activity client, which may be shared across components. */
export function useVoiceActivity(client: VoiceActivity): ActivityState
export function useVoiceActivity<T>(client: VoiceActivity, select: (state: ActivityState) => T): T
export function useVoiceActivity(client: VoiceActivity, select: (state: ActivityState) => unknown = identity) {
  return useSnapshot(client, select)
}

/** Subscribe alongside any active voice interaction without owning capture. */
export function useLiveCaptions(options?: LiveCaptionOptions): CaptionState {
  const client = useVoiceClient()
  const { maxCues = Infinity, maxChars = 42, maxSeconds = 6, pauseSeconds = 0.8 } = options ?? {}
  const captions = useMemo(() => createLiveCaptions(client, { maxCues, maxChars, maxSeconds, pauseSeconds }),
    [client, maxCues, maxChars, maxSeconds, pauseSeconds])
  useCommit(() => {
    captions.connect()
    return captions.dispose
  }, [captions])
  return useSnapshot(captions, identity)
}

export function useVoiceForm<T extends object, const K extends Extract<keyof T, string>>(
  adapter: FormAdapter<T>, fields: VoiceFields<NoInfer<T>, K>, options: VoiceFormOptions = {},
) {
  const client = useVoiceClient()
  const latest = useLatest({ adapter, fields })
  const { autoAdvance = true, commands = true } = options
  const schema = JSON.stringify((Object.keys(fields) as K[]).map(key => [key, fields[key].label]))
  const form = useMemo(() => {
    // Keep an active session across inline parser, validator and adapter changes.
    const rules = Object.create(null) as VoiceFields<T, K>
    for (const [key, label] of JSON.parse(schema) as [K, string | null][]) {
      rules[key] = {
        label: label ?? key,
        parse: text => latest.current.fields[key].parse(text),
        validate: (value, signal) => latest.current.fields[key].validate?.(value, signal),
      }
    }
    return createVoiceForm<T, K>(client, {
      read: name => latest.current.adapter.read(name),
      write: (name, value) => latest.current.adapter.write(name, value),
      focus: name => latest.current.adapter.focus?.(name),
      error: (name, message) => latest.current.adapter.error?.(name, message),
      validate: name => latest.current.adapter.validate?.(name) ?? true,
    }, rules, { autoAdvance, commands })
  }, [client, schema, latest, autoAdvance, commands])
  const snapshot = useSnapshot(form, identity)
  const control = useControl(form)
  return { ...form, ...snapshot, ...control }
}

export function useVoiceControls() {
  const { start, stop, pause, resume, cancel, toggle } = useVoiceClient()
  return useMemo(() => ({ start, stop, pause, resume, cancel, toggle }), [start, stop, pause, resume, cancel, toggle])
}

function useMic(input?: Microphone) {
  const context = useContext(MicContext)
  const mic = input ?? context
  if (!mic) throw Error('Pass a microphone or set VoiceProvider microphone')
  return mic
}

export function useMicrophone(input?: Microphone) {
  const mic = useMic(input)
  const snapshot = useSnapshot(mic, identity)
  return { ...snapshot, select: mic.select, refresh: mic.refresh }
}

export function useMicrophonePermission(input?: Microphone) {
  return useSnapshot(useMic(input), state => state.permission)
}

export function usePushToTalk(control?: TalkControl, onError?: (error: VoiceError) => void) {
  const client = useVoiceClient()
  const latest = useLatest({ control, onError })
  const hold = useMemo(() => {
    let owner: TalkControl | undefined
    return createPushToTalk({
      async start() {
        const status = client.getSnapshot().status
        if (status !== 'idle' && status !== 'error') return
        owner = latest.current.control ?? client
        await owner.start()
      },
      async stop() {
        const active = owner
        owner = undefined
        if (!active) return
        if (client.getSnapshot().status === 'starting') await client.cancel()
        else await active.stop()
      },
    }, error => latest.current.onError?.(error))
  }, [client, latest])
  useEffect(() => {
    window.addEventListener('blur', hold.release)
    return () => {
      window.removeEventListener('blur', hold.release)
      hold.release()
    }
  }, [hold])
  return hold
}
