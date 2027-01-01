import { test, expect } from 'bun:test'
import { createVoiceInput, type Selection } from '../src/input.js'
import { session } from './session.js'

test('replace selection once, preserve manual changes, flush on stop', async () => {
  const { client, partial, final } = session('one two!')
  let field: Selection = { value: 'a cat.', start: 2, end: 5 }
  const input = createVoiceInput(client, { read: () => field, write: next => { field = next } })
  await input.start()
  partial('draft')
  expect(field.value).toBe('a cat.')
  final('one')
  final('one')
  expect(field).toEqual({ value: 'a one.', start: 5, end: 5 })
  field = { value: 'my one.', start: 6, end: 6 }
  final('one two')
  await input.stop()
  expect(field.value).toBe('my one two!.')
  expect(input.isActive()).toBe(false)
})

test('exclusive ownership, append and replace, disposal drops late text', async () => {
  const { client, final } = session('late')
  let field = Object.freeze({ value: 'old', start: 0, end: 0 }) as Selection
  const options = { read: () => field, write: (next: Selection) => { field = next } }
  const a = createVoiceInput(client, { ...options, mode: 'append' })
  const b = createVoiceInput(client, { ...options, mode: 'replace' })
  await a.start()
  await expect(b.start()).rejects.toThrow('busy')
  await b.stop()
  final('new')
  await a.dispose()
  expect(field.value).toBe('old new')
  await b.start()
  final('hi')
  final('hi there')
  expect(field.value).toBe('hi there')
  await b.dispose()
})

test('field errors surface on the client and release capture', async () => {
  const { client, final } = session()
  const input = createVoiceInput(client, {
    read() { throw new Error('missing field') },
    write() {},
  })
  await input.start()
  final('draft')
  await client.stop()
  expect(client.getSnapshot().error?.message).toBe('missing field')
  expect(client.getSnapshot().status).toBe('error')
})
