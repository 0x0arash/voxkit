import { test, expect } from 'bun:test'
import { Window } from 'happy-dom'
import { act } from 'react'
import { renderToString } from 'react-dom/server'
import { createRoot } from 'react-dom/client'
import { createVoice, type VoiceAdapter } from '@voxkit/core'
import { createMicrophone, getVoiceCapabilities } from '@voxkit/microphone'
import { useVoiceControls, useMicrophone, useMicrophonePermission, usePushToTalk, VoiceProvider, useVoice, useVoiceModel } from '@voxkit/react'

test('SSR, selective updates and provider cleanup', async () => {
  let emit!: (s: string) => void
  let renders = 0
  const adapter: VoiceAdapter = {
    async open(e) {
      emit = e.partial
      return { async start() {}, async stop() {} }
    },
    async cached() { return false },
    async download() {},
  }
  const client = createVoice(adapter)
  function Status() {
    renders++
    return <span>{useVoice(s => s.status)} {useVoiceModel(m => m.status)}</span>
  }
  const tree = <VoiceProvider client={client}><Status /></VoiceProvider>
  expect(renderToString(tree)).toContain('idle')
  const window = new Window()
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true })
  const root = createRoot(document.createElement('div'))
  await act(async () => root.render(tree))
  await act(async () => client.start())
  const before = renders
  await act(async () => emit('draft'))
  expect(renders).toBe(before)
  await act(async () => root.unmount())
  expect(client.getSnapshot().status).toBe('idle')
  await window.happyDOM.close()
  for (const key of ['document','window','IS_REACT_ACT_ENVIRONMENT']) Reflect.deleteProperty(globalThis, key)
})

test('microphone and hold controls render without browser capture during SSR', () => {
  const microphone = createMicrophone()
  const client = createVoice({
    async cached() { return false }, async download() {},
    async open() { throw Error('Unexpected capture') },
  })
  function Controls() {
    const { devices, selected } = useMicrophone()
    const permission = useMicrophonePermission()
    const { bind } = usePushToTalk()
    const { toggle } = useVoiceControls()
    return <button {...bind} data-device={selected} onDoubleClick={() => void toggle()}>{permission}:{devices.length}</button>
  }
  const tree = <VoiceProvider client={client} microphone={microphone}><Controls /></VoiceProvider>
  expect(renderToString(tree)).toContain('unknown')
  expect(getVoiceCapabilities().microphone).toBe(false)
})
