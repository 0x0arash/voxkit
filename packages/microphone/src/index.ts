import { VoiceError, voiceError, type SnapshotStore, type VoiceAdapter } from '@voxkit/core'
import { store } from '@voxkit/core/store'

export interface MicrophoneState {
  readonly devices: readonly MediaDeviceInfo[]
  readonly selected: string
  readonly permission: PermissionState | 'unknown'
  readonly active: boolean
  readonly error: VoiceError | null
}

export interface MicrophoneLease {
  readonly stream: MediaStream
  setPaused(paused: boolean): void
  release(): void
}

export interface Microphone extends SnapshotStore<MicrophoneState> {
  refresh(): Promise<void>
  select(deviceId: string): Promise<void>
  acquire(onEnded?: (error: VoiceError) => void, signal?: AbortSignal): Promise<MicrophoneLease>
  dispose(): void
}

export function getVoiceCapabilities() {
  const devices = globalThis.navigator?.mediaDevices
  return {
    secureContext: globalThis.isSecureContext === true,
    microphone: typeof devices?.getUserMedia === 'function',
    enumerateDevices: typeof devices?.enumerateDevices === 'function',
    permissions: typeof globalThis.navigator?.permissions?.query === 'function',
    deviceChange: !!devices && 'ondevicechange' in devices,
    audioContext: typeof AudioContext !== 'undefined',
    audioWorklet: typeof AudioWorkletNode !== 'undefined',
    webAssembly: typeof WebAssembly !== 'undefined',
    workers: typeof Worker !== 'undefined',
    constraints: devices?.getSupportedConstraints?.() ?? {},
  }
}

function stopTracks(stream?: MediaStream) {
  stream?.getTracks().forEach(track => track.stop())
}

/** A stable Web Audio destination lets consumers keep their streams during a device swap. */
export function createMicrophone(constraints: MediaTrackConstraints = {}): Microphone {
  const state = store<MicrophoneState>({
    devices: [], selected: typeof constraints.deviceId === 'string' ? constraints.deviceId : '',
    permission: 'unknown', active: false, error: null,
  })
  const leases = new Map<MicrophoneLease, ((reason: VoiceError) => void) | undefined>()
  let context: AudioContext | undefined
  let output: MediaStreamAudioDestinationNode | undefined
  let source: MediaStreamAudioSourceNode | undefined
  let permission: PermissionStatus | undefined
  let subscribers = 0
  let watching = false
  let revision = 0
  let generation = 0
  let pending: Promise<void> | undefined
  let selected = constraints.deviceId
  const devices = () => globalThis.navigator?.mediaDevices

  function close() {
    generation++
    pending = undefined
    source?.disconnect()
    stopTracks(source?.mediaStream)
    stopTracks(output?.stream)
    void context?.close().catch(() => {})
    context = output = source = undefined
    if (state.getSnapshot().active) state.update({ active: false })
    unwatch()
  }

  function disconnect(reason: VoiceError) {
    const owners = [...leases]
    for (const [lease] of owners) lease.release()
    state.update({ error: reason })
    for (const [, notify] of owners) notify?.(reason)
  }

  async function refresh() {
    const api = devices()
    if (!api?.enumerateDevices) return
    const id = ++revision
    try {
      const list = (await api.enumerateDevices()).filter(item => item.kind === 'audioinput')
      if (id === revision) state.update({ devices: list })
    } catch (reason) {
      if (id === revision) state.update({ error: voiceError(reason, 'microphone-unavailable') })
    }
  }

  function permissionChanged() {
    if (!permission) return
    state.update({ permission: permission.state })
    if (permission.state === 'denied' && leases.size)
      disconnect(new VoiceError('permission-denied', 'Microphone permission was revoked'))
    void refresh()
  }

  function watch() {
    if (watching) return
    watching = true
    devices()?.addEventListener('devicechange', refresh)
    void refresh()
    void globalThis.navigator?.permissions?.query({ name: 'microphone' as PermissionName }).then(result => {
      if (!watching || permission) return
      permission = result
      result.addEventListener('change', permissionChanged)
      permissionChanged()
    }).catch(() => {}) // Firefox and Safari may reject this descriptor.
  }

  function unwatch() {
    if (!watching || subscribers || leases.size || pending) return
    watching = false
    revision++
    devices()?.removeEventListener('devicechange', refresh)
    permission?.removeEventListener('change', permissionChanged)
    permission = undefined
  }

  function syncInput() {
    const track = source?.mediaStream.getAudioTracks()[0]
    if (track) track.enabled = [...leases.keys()].some(lease => lease.stream.getAudioTracks()[0]?.enabled)
  }

  async function connect(deviceId: MediaTrackConstraints['deviceId']) {
    const api = devices()
    if (!api?.getUserMedia || typeof AudioContext === 'undefined')
      throw new VoiceError('unsupported-browser', 'Microphone capture requires Web Audio and HTTPS or localhost')
    const id = ++generation
    const audio = { ...constraints }
    if (deviceId) audio.deviceId = typeof deviceId === 'string' ? { exact: deviceId } : deviceId
    else delete audio.deviceId
    let input: MediaStream | undefined
    try {
      context ??= new AudioContext()
      const resume = context.resume()
      void resume.catch(() => {})
      input = await api.getUserMedia({ audio })
      await resume
      if (generation !== id || !context) throw new VoiceError('cancelled', 'Capture superseded')
      const track = input.getAudioTracks()[0]
      if (!track || track.readyState === 'ended') throw new VoiceError('microphone-unavailable', 'No active audio track')
      output ??= context.createMediaStreamDestination()
      const next = context.createMediaStreamSource(input)
      next.connect(output)
      source?.disconnect()
      stopTracks(source?.mediaStream)
      source = next
      input = undefined
      selected = deviceId
      track.addEventListener('ended', () => {
        if (source === next) disconnect(new VoiceError('device-disconnected', 'The input device disconnected'))
      }, { once: true })
      syncInput()
      state.update({ active: true, selected: typeof deviceId === 'string' ? deviceId : '', permission: 'granted', error: null })
      void refresh()
    } catch (reason) {
      stopTracks(input)
      const error = voiceError(reason, 'microphone-unavailable')
      if (generation === id) {
        if (!source) close()
        state.update({ error, ...(!source && error.code === 'permission-denied' && { permission: 'denied' as const }) })
      }
      throw error
    }
  }

  let waiting = 0
  return {
    getSnapshot: state.getSnapshot, getServerSnapshot: state.getServerSnapshot,
    subscribe(listener) {
      subscribers++
      watch()
      const off = state.subscribe(listener)
      let subscribed = true
      return () => {
        if (!subscribed) return
        subscribed = false
        off()
        subscribers--
        unwatch()
      }
    },
    refresh,
    async select(deviceId) {
      if (pending) await pending
      if (deviceId === selected) return
      if (source) return connect(deviceId)
      selected = deviceId
      state.update({ selected: deviceId, error: null })
    },
    async acquire(onEnded, signal) {
      signal?.throwIfAborted()
      watch()
      waiting++
      let aborted = false
      const abort = () => {
        aborted = true
        if (!--waiting && !leases.size) close()
      }
      signal?.addEventListener('abort', abort, { once: true })
      try {
        if (!source) {
          if (!pending) {
            const task = connect(selected)
            pending = task
            const done = () => { if (pending === task) pending = undefined }
            void task.then(done, done)
          }
          await pending
        }
        signal?.throwIfAborted()
        if (!output) throw new VoiceError('cancelled', 'Microphone closed')
        const stream = output.stream.clone()
        const lease: MicrophoneLease = {
          stream,
          setPaused(paused) {
            for (const track of stream.getAudioTracks()) track.enabled = !paused
            syncInput()
          },
          release() {
            if (!leases.delete(lease)) return
            stopTracks(stream)
            if (!leases.size && !waiting) close()
            else syncInput()
          },
        }
        leases.set(lease, onEnded)
        syncInput()
        return lease
      } finally {
        signal?.removeEventListener('abort', abort)
        if (!aborted) waiting--
        if (!waiting && !leases.size && !pending && context) close()
        unwatch()
      }
    },
    dispose() {
      for (const lease of [...leases.keys()]) lease.release()
      if (context || pending) close()
      unwatch()
    },
  }
}

/** The adapter must use events.stream as its audio input. */
export function withMicrophone(microphone: Microphone, adapter: VoiceAdapter): VoiceAdapter {
  return {
    cached: () => adapter.cached(),
    download: (signal, progress) => adapter.download(signal, progress),
    async open(events) {
      const lease = await microphone.acquire(events.error, events.signal)
      try {
        events.signal.throwIfAborted()
        events.signal.addEventListener('abort', lease.release, { once: true })
        const session = await adapter.open({ ...events, stream: lease.stream })
        return {
          async start() {
            await session.start()
            events.signal.removeEventListener('abort', lease.release)
          },
          setPaused: lease.setPaused,
          async stop() {
            try { await session.stop() } finally { lease.release() }
          },
        }
      } catch (error) {
        events.signal.removeEventListener('abort', lease.release)
        lease.release()
        throw error
      }
    },
  }
}
