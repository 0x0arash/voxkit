export interface SessionOptions {
  /** Stop on the first committed utterance when false. */
  continuous?: boolean
  /** Milliseconds of quiet, including initial silence. */
  autoStopAfterSilence?: number
  /** Listening milliseconds, excluding pauses. */
  maxDuration?: number
  /** Deadline in milliseconds for opening and starting an adapter. */
  startupTimeout?: number
  signal?: AbortSignal
}

export function checkLimits(options: SessionOptions) {
  for (const value of [options.autoStopAfterSilence, options.maxDuration, options.startupTimeout])
    if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 2147483647))
      throw new RangeError('Session limits must be between 0 and 2147483647 ms')
}

export function deadlines(options: SessionOptions, stop: () => void, timeout: () => void) {
  let remaining = options.maxDuration
  let began = 0
  let active = false
  let speaking = false
  let maximum: ReturnType<typeof setTimeout> | undefined
  let quiet: ReturnType<typeof setTimeout> | undefined
  const startup = options.startupTimeout ? setTimeout(timeout, options.startupTimeout) : undefined
  function activity(value?: boolean) {
    if (value !== undefined) speaking = value
    if (!active || !options.autoStopAfterSilence) return
    clearTimeout(quiet)
    if (!speaking) quiet = setTimeout(stop, options.autoStopAfterSilence)
  }
  function pause() {
    clearTimeout(startup)
    clearTimeout(maximum)
    clearTimeout(quiet)
    if (active && remaining !== undefined) remaining = Math.max(0, remaining - (performance.now() - began))
    active = speaking = false
  }
  return {
    activity, pause,
    resume() {
      clearTimeout(startup)
      active = true
      if (options.maxDuration) {
        began = performance.now()
        maximum = setTimeout(stop, remaining)
      }
      activity(speaking)
    },
  }
}
