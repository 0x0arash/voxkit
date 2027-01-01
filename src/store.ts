export function store<T extends object>(initial: T) {
  let state = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => state,
    getServerSnapshot: () => initial,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    update(patch: Partial<T>) {
      state = { ...state, ...patch }
      for (const listener of listeners) listener()
    },
  }
}

export function asError(reason: unknown) {
  return reason instanceof Error ? reason : new Error(String(reason))
}

