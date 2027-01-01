import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { serveDocs } from './serve-docs.mjs'

const server = await serveDocs()
const url = 'http://127.0.0.1:' + server.httpServer.address().port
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
  await page.setViewportSize({ width: 1440, height: 870 })
  await page.goto(url + '/docs')
  await page.getByRole('button', { name: /search/i }).first().click()
  await page.getByRole('dialog').locator('input').fill('validation')
  await page.getByRole('option', { name: /Voice forms/i }).first().click()
  await page.waitForURL('**/docs/forms*')
  assert.deepEqual(errors, [])
  console.log('Verified', queue.size, 'pages at desktop and mobile widths, plus search')
} finally {
  await browser?.close()
  await server.close()
}
