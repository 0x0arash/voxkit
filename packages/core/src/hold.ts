import { voiceError, type VoiceError } from './errors.js'

export interface TalkControl {
  start(): Promise<void>
  stop(): Promise<void>
}

/** One pointer or keyboard owner per hold. Release on blur, lost capture or teardown. */
export function createPushToTalk(control: TalkControl, onError?: (error: VoiceError) => void) {
  let owner: number | string | undefined
  function press(key: number | string = 'manual') {
    if (owner !== undefined) return
    owner = key
    void control.start().catch(reason => {
      if (owner === key) owner = undefined
      onError?.(voiceError(reason))
    })
  }
  function release() {
    if (owner === undefined) return
    owner = undefined
    void control.stop().catch(reason => onError?.(voiceError(reason)))
  }
  function pointerEnd(e: { pointerId: number }) {
    if (owner === e.pointerId) release()
  }
  type Key = { key: string; preventDefault(): void }
  return {
    press, release,
    bind: {
      onPointerDown(e: { button: number; pointerId: number; currentTarget: { setPointerCapture(id: number): void } }) {
        if (e.button !== 0 || owner !== undefined) return
        e.currentTarget.setPointerCapture(e.pointerId)
        press(e.pointerId)
      },
      onPointerUp: pointerEnd, onPointerCancel: pointerEnd, onLostPointerCapture: pointerEnd,
      onBlur: release,
      onKeyDown(e: Key & { repeat: boolean }) {
        if (e.key !== ' ' && e.key !== 'Enter') return
        e.preventDefault()
        if (!e.repeat) press(e.key)
      },
      onKeyUp(e: Key) {
        if (owner !== e.key) return
        e.preventDefault()
        release()
      },
    },
  }
}
