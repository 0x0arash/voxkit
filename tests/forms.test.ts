import { expect, test } from 'bun:test'
import { createVoiceForm, type FormAdapter } from '@voxkit/forms'
import { session } from './session.js'

function setup() {
  const voice = session()
  const values = { name: '', age: 20, hidden: true }
  const adapter: FormAdapter<typeof values> = {
    read: field => values[field],
    write(field, value) { values[field] = value },
  }
  const form = createVoiceForm(voice.client, adapter, {
    name: { label: 'Full name', parse: text => text, validate: v => !v ? 'Required' : undefined },
    age: {
      parse: Number,
      validate: value => Number.isInteger(value) && value >= 18 ? undefined : 'Invalid age',
    },
  })
  if (false) {
    // @ts-expect-error unconfigured field
    form.goTo('hidden')
    // @ts-expect-error age requires a number
    createVoiceForm(voice.client, adapter, { age: { parse: (s: string) => s } })
  }
  return { ...voice, values, adapter, form }
}

test('only final text fills typed fields, with validation and navigation', async () => {
  const { form, partial, final, values } = setup()
  await form.start()
  partial('Alex')
  expect(values.name).toBe('')
  final('Alex')
  await Bun.sleep(0)
  expect(form.getSnapshot().field).toBe('age')
  expect(values.name).toBe('Alex')
  expect(await form.accept('bad')).toBe(false)
  expect(values.age).toBe(20)
  expect(form.getSnapshot().error).toBe('Invalid age')
  expect(await form.accept('27')).toBe(true)
  expect(values.age).toBe(27)
  expect(form.next()).toBe(false)
  final('Alex go to full name.')
  expect(form.getSnapshot().field).toBe('name')
  final('Alex go to full name. Next field.')
  expect(form.getSnapshot().field).toBe('age')
  expect(form.previous()).toBe(true)
  await form.stop()
})

test('navigation and disposal invalidate pending validation', async () => {
  const { client, adapter, values } = setup()
  let release!: () => void
  const form = createVoiceForm(client, adapter, {
    name: { parse: String, validate: async () => { await new Promise<void>(resolve => { release = resolve }); return undefined } },
    age: { parse: Number },
  })
  const first = form.accept('late')
  form.goTo('age')
  release()
  expect(await first).toBe(false)
  form.previous()
  const second = form.accept('stale')
  await form.dispose()
  release()
  expect(await second).toBe(false)
  expect(values.name).toBe('')
})

test('submission requires confirmation and revalidates all fields', async () => {
  const { form, final } = setup()
  let calls = 0
  const submit = () => { calls++ }
  await form.start()
  final('submit form')
  expect(form.getSnapshot().confirming).toBe(true)
  expect(await form.confirmSubmit(submit)).toBe(false)
  expect(form.getSnapshot().field).toBe('name')
  await form.accept('Alex')
  expect(await form.confirmSubmit(submit)).toBe(false)
  form.requestSubmit()
  await Promise.all([form.confirmSubmit(submit), form.confirmSubmit(submit)])
  expect(calls).toBe(1)
  await form.dispose()
})
