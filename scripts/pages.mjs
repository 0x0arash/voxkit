import { execFileSync } from 'node:child_process'
import { readdirSync, statSync, appendFileSync } from 'node:fs'

export function targets(paths) {
  const apps = new Set()
  for (const path of paths) {
    if (path.startsWith('apps/docs/') || /^scripts\/(serve-)?docs\.mjs$/.test(path)) apps.add('docs')
    else if (/^(apps\/playground|packages|examples\/react-vite)\//.test(path) || path === 'scripts/forms.mjs') apps.add('playground')
    else if (/^(bun\.lock|package\.json|tsconfig.*\.json|scripts\/pages\.mjs|\.github\/workflows\/ci\.yml)$/.test(path) || path.startsWith('tooling/')) return ['docs', 'playground']
  }
  return [...apps].sort()
}

if (import.meta.main) {
  const base = process.env.BASE_SHA
  let apps = ['docs', 'playground']
  if (base && /^[a-f0-9]{40}$/.test(base) && !/^0+$/.test(base)) {
    try {
      const changes = execFileSync('git', ['diff', '--no-renames', '--name-only', '-z', base, 'HEAD'], { encoding: 'utf8' })
      apps = targets(changes.split('\0'))
    } catch {
      console.warn('Comparison unavailable. Including both apps.')
    }
  }
  for (const app of apps) {
    const root = app === 'docs' ? 'apps/docs/out' : 'apps/playground/dist'
    const entries = readdirSync(root, { recursive: true, withFileTypes: true })
    if (!entries.some(entry => entry.name === 'index.html' && entry.isFile())) throw Error('Missing index in ' + root)
    for (const entry of entries) {
      if (entry.isSymbolicLink() || entry.name === '_worker.js') throw Error('Unexpected Pages asset ' + entry.name)
      if (entry.isFile() && statSync(entry.parentPath + '/' + entry.name).size > 25 * 1024 ** 2)
        throw Error('Pages asset exceeds 25 MiB: ' + entry.name)
    }
  }
  console.log('Pages targets', apps)
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'apps=' + JSON.stringify(apps) + '\n')
}
