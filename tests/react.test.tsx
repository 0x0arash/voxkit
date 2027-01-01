import { test, expect } from 'bun:test'
import { Window } from 'happy-dom'
import { act } from 'react'
import { renderToString } from 'react-dom/server'
import { createRoot } from 'react-dom/client'
import { createVoice, type VoiceAdapter } from '../src/index.js'
import { VoiceProvider, useVoice, useVoiceModel } from '../src/react.js'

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
