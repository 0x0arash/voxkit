import { test, expect } from 'bun:test'
import { bootstrap, matchesTrust, version } from '../tooling/build/bootstrap.js'
import { initialOrder as order } from '../tooling/build/release-plan.mjs'

const packages = order.map(key => ({ name: '@voxkit/' + key, path: key, integrity: 'hash' }))

test('preview, interrupted trust setup and safe resume', async () => {
  const published = new Map<string, string>()
  const grants = new Set<string>()
  const calls: string[][] = []
  const ops: Parameters<typeof bootstrap>[1] = {
    async metadata(name) {
      if (calls.length && calls.length <= 13) expect(published.size).toBe(13)
      const integrity = published.get(name)
      return integrity ? { name, versions: { [version]: { dist: { integrity } } }, 'dist-tags': { next: version } } : null
    },
    trust: pkg => grants.has(pkg.name) ? 'matched' : 'create',
    record(pkg) { grants.add(pkg.name) },
    log() {},
    run(args) {
      calls.push(args)
      if (args[0] === 'publish') {
        expect(args).toContain('--tag=next')
        published.set('@voxkit/' + args[1], 'hash')
      } else {
        expect(published.size).toBe(13)
        expect(args).toContain('--allow-publish')
        if (calls.length === 15) throw Error('interrupted')
      }
    },
  }
  await bootstrap(packages, ops, false)
  expect(calls).toHaveLength(0)
  await expect(bootstrap(packages, ops, true)).rejects.toThrow('interrupted')
  await bootstrap(packages, ops, true)
  expect(grants.size).toBe(13)
  expect(calls).toHaveLength(27)
  published.clear()
  published.set('@voxkit/webrtc', 'different')
  await expect(bootstrap(packages, ops, true)).rejects.toThrow()
  expect(calls).toHaveLength(27)
})

test('trust must match repository, workflow, environment and publish permission', () => {
  const grant = { type: 'github', repository: '0x0arash/voxkit', file: 'release.yml', environment: 'npm', permissions: ['createPackage'] }
  expect(matchesTrust(grant)).toBe(true)
  for (const key of Object.keys(grant)) expect(matchesTrust({ ...grant, [key]: null })).toBe(false)
})
