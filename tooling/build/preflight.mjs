import { createHash } from 'node:crypto'
import { changelog } from './changelog.mjs'
import assert from 'node:assert/strict'
import { appendFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { inspect, decide } from './release-plan.mjs'

const repo = '0x0arash/voxkit'
const sha = process.env.GITHUB_SHA
assert.equal(process.env.GITHUB_REPOSITORY, repo)
assert.equal(process.env.GITHUB_REF, 'refs/heads/main')
assert.equal(process.env.GITHUB_EVENT_NAME, 'workflow_dispatch')
assert.match(sha, /^[0-9a-f]{40}$/)
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 8_000_000 })
const result = JSON.parse(gh('attestation', 'verify', './artifacts/voxkit-core-' +
  JSON.parse(readFileSync('packages/core/package.json', 'utf8')).version + '.tgz',
  '--repo', repo, '--signer-workflow', repo + '/.github/workflows/ci.yml',
  '--source-ref', 'refs/heads/main', '--source-digest', sha,
  '--deny-self-hosted-runners', '--format', 'json'))
const packages = inspect('artifacts', result[0].verificationResult.statement.subject)
const final = process.argv.includes('--final')
const { notes, tag, sha: head } = changelog()
assert.equal(head, sha)
const digest = createHash('sha256').update(notes).digest('hex')
if (final) {
  assert.equal(process.env.MODE, 'publish')
  assert.equal(process.env.CONFIRMATION, sha)
  assert.equal(process.env.PREVIEW, digest, 'Changelog changed after review')
}
const pending = []
const missing = []
const report = ['## Release preflight', '', '| Package | Version | Decision |', '|---|---|---|']
for (const pkg of packages) {
  let action
  for (const delay of final ? [0, 2000, 5000, ...Array(30).fill(10000)] : [0]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay))
    const response = await fetch('https://registry.npmjs.org/' + pkg.name.replace('/', '%2F'),
      { signal: AbortSignal.timeout(15000) })
    assert(response.ok || response.status === 404, 'Registry check failed: ' + pkg.name)
    action = decide(pkg, response.ok ? await response.json() : null)
    if (action === 'skip') break
  }
  if (final) assert.equal(action, 'skip', 'Unverified npm package: ' + pkg.name)
  report.push('| ' + pkg.name + ' | ' + pkg.version + ' | ' + action + ' |')
  if (action === 'initialize') missing.push(pkg.name)
  if (action === 'publish') pending.push(pkg.sha256 + ':' + pkg.file)
}
console.log(report.join('\n'))
appendFileSync(process.env.GITHUB_STEP_SUMMARY, report.join('\n') + '\n')
if (missing.length && process.env.MODE === 'publish')
  throw Error('First publication required before trusted release: ' + missing.join(', '))
appendFileSync(process.env.GITHUB_OUTPUT, 'plan=' + (missing.length ? '' : pending.join(' ')) + '\n')

appendFileSync(process.env.GITHUB_STEP_SUMMARY, '\n' + notes + '\n')
appendFileSync(process.env.GITHUB_OUTPUT, 'preview=' + digest + '\n')
if (final) {
  const api = 'repos/' + repo
  const releases = JSON.parse(gh('api', api + '/releases?per_page=100', '--paginate', '--slurp')).flat()
  const existing = releases.find(item => item.tag_name === tag)
  if (existing) {
    assert(!existing.draft && !existing.prerelease && existing.target_commitish === sha,
      'Conflicting GitHub release. Inspect ' + tag)
    console.log('Already released: ' + existing.html_url)
  } else {
    assert.equal(gh('api', api + '/commits/main', '--jq', '.sha').trim(), sha)
    const refs = JSON.parse(gh('api', api + '/git/matching-refs/tags/' + tag))
    const ref = refs.find(item => item.ref === 'refs/tags/' + tag)
    if (ref) assert.equal(ref.object.sha, sha, 'Conflicting tag')
    const payload = { tag_name: tag, target_commitish: sha, name: 'Voxkit ' + tag, body: notes }
    const created = execFileSync('gh', ['api', api + '/releases', '--method', 'POST', '--input', '-'],
      { input: JSON.stringify(payload), encoding: 'utf8' })
    console.log(JSON.parse(created).html_url)
  }
}
