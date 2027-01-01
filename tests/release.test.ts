import { expect, test } from 'bun:test'
import { order, decide } from '../tooling/build/release-plan.mjs'
import { readdirSync, readFileSync } from 'node:fs'

test('release order includes all scoped packages exactly once, dependencies first', () => {
  expect([...order].sort()).toEqual(readdirSync('packages').sort())
  const seen = new Set<string>()
  for (const name of order) {
    const pkg = JSON.parse(readFileSync('packages/' + name + '/package.json', 'utf8'))
    expect(pkg.name).toBe('@voxkit/' + name)
    for (const dep of Object.keys(pkg.dependencies)) expect(seen.has(dep)).toBe(true)
    seen.add(pkg.name)
  }
  expect(seen.size).toBe(13)
})

test('missing names block releases and retries skip only matching content', () => {
  const candidate = { name: '@voxkit/core', version: '1.0.0', integrity: 'expected' }
  expect(decide(candidate, null)).toBe('initialize')
  expect(decide(candidate, { versions: { '1.0.0-rc.0': {} } })).toBe('publish')
  const existing = (integrity: string) => ({ versions: { '1.0.0': { dist: { integrity } } } })
  expect(decide(candidate, existing('expected'))).toBe('skip')
  expect(() => decide(candidate, existing('different'))).toThrow()
  expect(() => decide(candidate, { 'dist-tags': { latest: '1.1.0' } })).toThrow()
})

test('only manual releases can reach the protected job', () => {
  const workflow = Bun.YAML.parse(readFileSync('.github/workflows/release.yml', 'utf8')) as {
    on: { workflow_dispatch: { inputs: { mode: { default: string } } } }
    jobs: Record<'publish' | 'preflight' | 'github-release', { needs: string[], environment: string, if: string, permissions: Record<string, string> }>
  }
  expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch'])
  expect(workflow.on.workflow_dispatch.inputs.mode.default).toBe('check')
  expect(workflow.jobs.preflight.permissions['id-token']).toBeUndefined()
  const release = workflow.jobs['github-release']
  expect(release.needs).toEqual(['preflight', 'publish'])
  expect(release.if).toBe(workflow.jobs.publish.if)
  expect(release.permissions.contents).toBe('write')
  expect(release.permissions['id-token']).toBeUndefined()
  expect(workflow.jobs.publish.permissions.contents).toBe('read')
  expect(workflow.jobs.publish.environment).toBe('npm')
  expect(workflow.jobs.publish.permissions['id-token']).toBe('write')
  expect(workflow.jobs.publish.if).toContain('inputs.confirmation == github.sha')
  expect(workflow.jobs.publish.if).toContain("inputs.mode == 'publish'")
})
