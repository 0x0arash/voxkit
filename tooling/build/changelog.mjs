import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { order } from './release-plan.mjs'

const url = 'https://github.com/0x0arash/voxkit'
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()

export function releaseTag(versions) {
  for (const version of versions) assert.match(version, /^\d+\.\d+\.\d+$/)
  return new Set(versions).size === 1 ? 'v' + versions[0]
    : 'packages-' + createHash('sha256').update(JSON.stringify(versions)).digest('hex').slice(0, 16)
}

export function sections(log) {
  const groups = { Breaking: [], Features: [], Fixes: [], Performance: [], Documentation: [], Other: [] }
  const labels = { feat: 'Features', fix: 'Fixes', perf: 'Performance', docs: 'Documentation' }
  for (const line of log.split('\n').filter(Boolean)) {
    const [sha, subject, breaking] = line.split('\t')
    assert.match(sha, /^[a-f0-9]{40}$/)
    const match = /^(\w+)(\([^)]+\))?(!)?: (.+)$/.exec(subject)
    const group = breaking || match?.[3] ? 'Breaking' : Object.hasOwn(labels, match?.[1]) ? labels[match[1]] : 'Other'
    const title = match ? (match[2]?.slice(1, -1) ? match[2].slice(1, -1) + ' — ' : '') + match[4] : subject
    const safe = title.replace(/[^\p{L}\p{N} .,–—]/gu, c => '&#' + c.codePointAt(0) + ';')
    groups[group].push('- ' + safe + ' ([' + sha.slice(0, 7) + '](' + url + '/commit/' + sha + '))')
  }
  return Object.entries(groups).filter(([, items]) => items.length)
    .map(([label, items]) => '## ' + label + '\n\n' + items.join('\n')).join('\n\n')
}

export function changelog() {
  const versions = order.map(key => JSON.parse(readFileSync('packages/' + key + '/package.json', 'utf8')).version)
  const tag = releaseTag(versions)
  const sha = git('rev-parse', 'HEAD')
  if (git('tag', '--list', tag)) assert.equal(git('rev-list', '-1', tag), sha, 'Release tag belongs to another revision')
  const prior = git('tag', '--merged', 'HEAD').split('\n').filter(t =>
    t !== tag && /^(v\d+\.\d+\.\d+|packages-[a-f0-9]{16})$/.test(t))
  const refs = new Map(prior.map(t => [git('rev-list', '-1', t), t]))
  const previous = prior.length ? refs.get(git('rev-list', '--topo-order', 'HEAD').split('\n').find(id => refs.has(id))) : null
  const range = previous ? previous + '..HEAD' : 'HEAD'
  const fields = git('log', '-z', '--no-merges', '--format=%H%x00%s%x00%b', range).split('\0')
  const commits = []
  for (let i = 0; i + 2 < fields.length; i += 3) {
    const breaking = /^BREAKING[ -]CHANGE:/m.test(fields[i + 2])
    commits.push([fields[i], fields[i + 1].replaceAll('\t', ' '), breaking ? '!' : ''].join('\t'))
  }
  const history = commits.join('\n')
  const packages = order.map((key, i) => '- [@voxkit/' + key + '@' + versions[i] + '](https://www.npmjs.com/package/@voxkit/' + key + '/v/' + versions[i] + ')')
  const link = previous ? url + '/compare/' + previous + '...' + sha : url + '/commits/' + sha
  const notes = ['# Voxkit ' + tag, sections(history), '## Packages', packages.join('\n'), '[Full history](' + link + ')'].join('\n\n')
  assert(notes.length < 120000, 'Release notes too long')
  return { tag, notes, sha }
}

if (import.meta.main) console.log(changelog().notes)
