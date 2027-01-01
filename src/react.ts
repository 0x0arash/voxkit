'use client'

import { createContext, createElement, useContext, useEffect, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import type { Voice, VoiceState, ModelState } from './index.js'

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
