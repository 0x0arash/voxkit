import { expect, test } from 'bun:test'
import { releaseTag, sections } from '../tooling/build/changelog.mjs'

test('release tags track the full version set', () => {
  expect(releaseTag(['1.0.0', '1.0.0'])).toBe('v1.0.0')
  expect(releaseTag(['1.0.1', '1.0.0'])).not.toBe(releaseTag(['1.0.0', '1.0.1']))
  expect(() => releaseTag(['1.0.0-rc.0'])).toThrow()
})

test('release notes group changes and escape untrusted subjects', () => {
  const log = ['feat(core)!: rename', 'fix: <a> @user', 'perf: cache', 'docs: update\t!']
  const notes = sections(log.map(subject => 'a'.repeat(40) + '\t' + subject).join('\n'))
  expect(notes).toContain('## Breaking')
  expect(notes).toContain('## Performance')
  expect(notes).toContain('## Fixes')
  expect(notes).not.toContain('## Documentation')
  expect(notes).not.toContain('<a>')
  expect(notes).not.toContain('@user')
})
