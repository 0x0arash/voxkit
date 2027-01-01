import { expect, test } from 'bun:test'
import { Window } from 'happy-dom'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { UseFormReturn } from 'react-hook-form'
import { VoiceProvider, useVoiceForm } from '@voxkit/react'
import { reactHookForm } from '@voxkit/react-hook-form'
import { session } from './session.js'

type Profile = { person: { name: string, age: number } }

test('nested React Hook Form fields focus, validate and use current callbacks', async () => {
  const window = new Window()
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true })
  const { useForm } = await import('react-hook-form')
  const div = document.createElement('div')
  document.body.append(div)
  const root = createRoot(div)
  const { client, final } = session()
  let host!: UseFormReturn<Profile>
  let active = false
  let go!: () => void
  let accept!: (text: string) => Promise<boolean>
  function Fields({ min }: { min: number }) {
    host = useForm<Profile>({ defaultValues: { person: { name: '', age: 20 } } })
    const voice = useVoiceForm(reactHookForm(host), {
      'person.name': { parse: text => text },
      'person.age': { parse: Number, validate: age => age < min ? 'Too young' : undefined },
    })
    if (false) {
      // @ts-expect-error nested names only
      voice.goTo('age')
    }
    active = voice.active
    accept = voice.accept
    go = () => voice.goTo('person.name')
    return <>
      <input {...host.register('person.name', { required: true })} />
      <input {...host.register('person.age', { max: 99 })} />
      <button onClick={() => void voice.start()}>start</button>
    </>
  }
  async function expectFocus(index: number) {
    const target = div.querySelectorAll('input')[index]
    for (let i = 0; i < 50 && document.activeElement !== target; i++) await Bun.sleep(2)
    expect(document.activeElement === target).toBe(true)
  }
  const render = (min: number) => root.render(<VoiceProvider client={client}><Fields min={min} /></VoiceProvider>)
  try {
    await act(async () => render(18))
    await act(async () => div.querySelector('button')!.click())
    await act(async () => final('Alex'))
    expect(host.getValues('person.name')).toBe('Alex')
    await expectFocus(1)
    await act(async () => render(21))
    expect(active).toBe(true)
    await act(async () => { expect(await accept('19')).toBe(false) })
    expect(host.getFieldState('person.age').error?.message).toBe('Too young')
    expect(host.getValues('person.age')).toBe(20)
    await act(async () => { expect(await accept('100')).toBe(false) })
    expect(host.getFieldState('person.age').error?.type).toBe('max')
    await act(async () => { expect(await accept('42')).toBe(true) })
    expect(host.getValues('person.age')).toBe(42)
    expect(host.getFieldState('person.age').isDirty).toBe(true)
    expect(host.getFieldState('person.age').isTouched).toBe(true)
    await act(async () => go())
    await expectFocus(0)
  } finally {
    await act(async () => root.unmount())
    await window.happyDOM.close()
    for (const key of ['document','window','IS_REACT_ACT_ENVIRONMENT']) Reflect.deleteProperty(globalThis, key)
  }
})
