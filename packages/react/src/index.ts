'use client'

import { createContext, createElement, useContext, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import type { VoiceActivity, ActivityState } from '@voxkit/activity'
import { createLiveCaptions, type LiveCaptionOptions, type CaptionState } from '@voxkit/captions'
import { createVoiceInput, type VoiceInputOptions } from '@voxkit/input'
import { createVoiceSearch, type VoiceSearchOptions } from '@voxkit/search'
import { createVoiceCommands, type Commands, type CommandParams } from '@voxkit/commands'
import type { Interaction } from '@voxkit/core/interaction'

import type { ReactNode } from 'react'
import type { Voice, VoiceState, ModelState } from '@voxkit/core'

const Context = createContext<Voice | null>(null)

export function VoiceProvider({ client, children, disposeOnUnmount = true }: {
  client: Voice
  children?: ReactNode
  disposeOnUnmount?: boolean
}) {
  useEffect(() => () => {
    if (disposeOnUnmount) void client.dispose().catch(() => {})
  }, [client, disposeOnUnmount])
  return createElement(Context.Provider, { value: client }, children)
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

function useControl(control: Interaction) {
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

export function useVoiceCommands<const P extends string>(commands: Commands<P>) {
  const client = useVoiceClient()
  const latest = useLatest(commands)
  const keys = JSON.stringify(Object.keys(commands))
  return useControl(useMemo(() => {
    const handlers = Object.create(null) as Commands<P>
    for (const key of JSON.parse(keys) as P[]) {
      handlers[key] = (params: CommandParams<P>) => latest.current[key]?.(params)
    }
    return createVoiceCommands(client, handlers)
  }, [client, keys, latest]))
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
