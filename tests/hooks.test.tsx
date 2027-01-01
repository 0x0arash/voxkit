import { expect, test } from 'bun:test'
import { Window } from 'happy-dom'
import { act, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { useLiveCaptions, useVoiceActivity, VoiceProvider, useVoiceCommands, useVoiceInput, useVoiceSearch } from '@voxkit/react'
import { createVoiceActivity } from '@voxkit/activity'
import { textField } from '@voxkit/input'
import { session } from './session.js'

test('React modes share one client, retain fresh handlers and release on unmount', async () => {
  const window = new Window()
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true })
  const { client, final } = session()
  const div = document.createElement('div')
  const root = createRoot(div)
  const calls: string[] = []
  type Controls = ReturnType<typeof useVoiceInput>
  let input!: Controls, commands!: Controls, search!: Controls
  function App({ prefix }: { prefix: string }) {
    const ref = useRef<HTMLTextAreaElement>(null)
    const [value, setValue] = useState('old')
    input = useVoiceInput(textField(() => ref.current, setValue))
    commands = useVoiceCommands({ 'open :page': ({ page }) => calls.push(prefix + page) })
    search = useVoiceSearch({ onSearch: q => calls.push(q) })
    return <textarea ref={ref} value={value} onChange={e => setValue(e.target.value)} />
  }
  const render = (prefix: string) => root.render(<VoiceProvider client={client}><App prefix={prefix} /></VoiceProvider>)
  try {
    await act(async () => render('a'))
    const el = div.querySelector('textarea')!
    el.setSelectionRange(0, 3)
    await act(async () => input.start())
    expect(input.active).toBe(true)
    expect(commands.active).toBe(false)
    await act(async () => final('open settings'))
    expect(el.value).toBe('open settings')
    expect(calls).toEqual([])
    await act(async () => input.stop())
    expect(input.active).toBe(false)
    await act(async () => commands.start())
    await act(async () => render('b'))
    await act(async () => final('open home'))
    await act(async () => commands.stop())
    await act(async () => search.start())
    await act(async () => final('coffee'))
    expect(calls).toEqual(['bhome', 'coffee'])
  } finally {
    await act(async () => root.unmount())
    await window.happyDOM.close()
    for (const key of ['document','window','IS_REACT_ACT_ENVIRONMENT']) Reflect.deleteProperty(globalThis, key)
  }
  expect(client.getSnapshot().status).toBe('idle')
})

test('live captions observe an existing session and activity selectors skip level changes', async () => {
  const window = new Window()
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true })
  const { client, partial, final } = session()
  let feed!: (voice: boolean) => void
  const activity = createVoiceActivity({
    async open(events) {
      feed = voice => events.frame({ duration: 100, level: 0.2, voice })
      return () => {}
    },
  })
  let renders = 0
  function Speaking() {
    renders++
    return <span>{useVoiceActivity(activity, s => s.speaking) ? 'speech' : 'quiet'}</span>
  }
  function Captions() {
    const { partial, cues } = useLiveCaptions()
    return <span>{partial || cues.at(-1)?.text}</span>
  }
  const div = document.createElement('div')
  const root = createRoot(div)
  try {
    await act(async () => root.render(<VoiceProvider client={client} disposeOnUnmount={false}>
      <Speaking /><Captions />
    </VoiceProvider>))
    await act(async () => { await client.start(); await activity.start() })
    const count = renders
    await act(async () => { feed(false); partial('draft') })
    expect(renders).toBe(count)
    expect(div.textContent).toBe('quietdraft')
    await act(async () => {
      feed(true)
      final('hi', [{ start: 0, end: 1, text: 'hi' }])
    })
    expect(div.textContent).toBe('speechhi')
    await act(async () => root.unmount())
    expect(client.getSnapshot().status).toBe('listening')
    expect(activity.getSnapshot().status).toBe('listening')
  } finally {
    await client.stop()
    await activity.stop()
    await window.happyDOM.close()
    for (const key of ['document','window','IS_REACT_ACT_ENVIRONMENT']) Reflect.deleteProperty(globalThis, key)
  }
})
