import { readdirSync } from 'node:fs'

// Read-only. Never log registry credentials, profile details or other org members.
const registry = 'https://registry.npmjs.org/'
function query(...args: string[]) {
  const run = Bun.spawnSync(['npm', ...args, '--json', '--registry=' + registry, '--fetch-retries=1'])
  try {
    const data = JSON.parse(run.stdout.toString())
    if (run.exitCode !== 0 || data?.error) return { code: String(data?.error?.code ?? 'unknown') }
    return { data }
  } catch {
    return { code: run.stderr.toString().match(/\bE[A-Z0-9]+\b/)?.[0] ?? 'unknown' }
  }
}

const packages = await Promise.all(readdirSync('packages').map(async dir => {
  const pkg = await Bun.file('packages/' + dir + '/package.json').json()
  return { name: String(pkg.name), version: String(pkg.version) }
}))
const identity = query('whoami')
const user = typeof identity.data === 'string' ? identity.data : undefined
const members = user ? query('org', 'ls', 'voxkit') : undefined
const role = user && members?.data?.[user]
const grants = user ? query('access', 'list', 'packages', user) : undefined
console.log('npm account:', user ?? identity.code, '| @voxkit role:', role || members?.code || 'unverified')
let unknown = !user || !role || !grants?.data
for (const { name, version } of packages) {
  const result = query('view', name, 'versions')
  const permission = grants?.data?.[name]
  let access: string
  if (result.code === 'E404' && !permission) {
    access = name.startsWith('@voxkit/')
      ? role ? 'No visible package. Org member can create scoped packages.' : 'No visible package. Org role unverified.'
      : 'No visible unscoped package. First publication eligibility unconfirmed.'
  } else if (result.data) {
    const versions = [result.data].flat()
    access = String(permission ?? 'no confirmed grant')
    if (versions.includes(version)) access += ' (version already exists)'
    if (permission !== 'read-write' || versions.includes(version)) unknown = true
  } else {
    access = 'Unverified: ' + (result.code ?? 'registry error')
    unknown = true
  }
  console.log(name, access)
}
console.log('Read-only observations only. No dry run proves acceptance of a new name or satisfaction of MFA.')
if (unknown) process.exitCode = 1
