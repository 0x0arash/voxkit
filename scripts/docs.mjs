import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

const dir = resolve('apps/docs')
const next = createRequire(resolve(dir, 'package.json'))('next')
const app = next({ dev: false, dir })
await app.prepare()
const server = createServer(app.getRequestHandler())
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const url = 'http://127.0.0.1:' + server.address().port
let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(8000)
  const queue = new Set(['/'])
  for (const path of queue) {
    const response = await page.goto(url + path)
    assert.equal(response.status(), 200, path)
    await page.locator('h1').first().waitFor()
    const hrefs = await page.locator('a[href^="/docs"]').evaluateAll(links => links.map(a => a.pathname))
    for (const href of hrefs) queue.add(href)
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 870 })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      assert(overflow <= 1, path + ' overflowed ' + width + ' by ' + overflow)
    }
  }
  assert(queue.size >= 10, 'Missing documentation links')
  const response = await page.request.get(url + '/api/search?query=voice')
  assert((await response.json()).some(item => item.url.includes('forms')))
  assert.deepEqual(errors, [])
  console.log('Verified', queue.size, 'pages at desktop and mobile widths, plus search')
} finally {
  await browser?.close()
  server.closeAllConnections()
  server.close()
  await app.close()
}
