import { mkdirSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const destination = resolve('artifacts')
mkdirSync(destination, { recursive: true })
for (const name of readdirSync('packages')) {
  const cwd = resolve('packages', name)
  const result = Bun.spawnSync([process.execPath, 'pm', 'pack', '--destination', destination], { cwd })
  if (result.exitCode !== 0) throw Error(result.stderr.toString())
  console.log('Packed', name)
}
