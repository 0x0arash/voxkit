import { expect, test } from 'bun:test'
import { createCommandMatcher, createVoiceCommands } from '../src/commands.js'
import { session } from './session.js'

test('typed named captures, rest, punctuation and literal priority', () => {
  const calls: string[] = []
  const match = createCommandMatcher({
    'open :page': ({ page }) => calls.push(page.toUpperCase()),
    'open settings': () => calls.push('exact'),
    'send :what to :name*': ({ what, name }) => calls.push(what + ':' + name),
  })
  expect(match('OPEN Settings.')).toBe('open settings')
  match('Open inbox')
  match('send Email to Mary Jane!')
  expect(match('open')).toBeUndefined()
  expect(calls).toEqual(['exact', 'INBOX', 'Email:Mary Jane'])
  expect(() => createCommandMatcher({ ':x* here': () => {} })).toThrow()
  expect(() => createCommandMatcher({ ':x :x': () => {} })).toThrow()
  createCommandMatcher({
    // @ts-expect-error only page exists
    'open :page': ({ missing }) => missing,
  })
})

test('partial, repeated and stale results never dispatch twice', async () => {
  const { client, final, partial } = session()
  let runs = 0
  const commands = createVoiceCommands(client, { 'go': () => runs++ })
  await commands.start()
  partial('go')
  expect(runs).toBe(0)
  final('go')
  final('go')
  final('go go')
  await commands.stop()
  final('go go go')
  expect(runs).toBe(2)
})
