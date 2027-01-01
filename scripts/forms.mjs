import { chromium } from 'playwright-core'
import { createServer, preview } from 'vite'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'

const config = { root: 'apps/playground', server: { host: '127.0.0.1' }, preview: { host: '127.0.0.1' } }
const server = process.env.VOXKIT_PREVIEW ? await preview(config) : await createServer(config)
if (!process.env.VOXKIT_PREVIEW) await server.listen()
let browser
try {
  const wav = process.env.VOXKIT_TEST_WAV
  browser = await chromium.launch({ channel: 'chrome', args: [
    '--disable-extensions', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
    ...(wav ? ['--use-file-for-fake-audio-capture=' + resolve(wav)] : []),
  ] })
  const page = await browser.newPage()
  page.setDefaultTimeout(7000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const remote = []
  page.on('request', r => { if (r.url().startsWith('https:')) remote.push(r.url()) })
  await page.goto(server.resolvedUrls.local[0])
  await page.getByText('Voice form', { exact: true }).click()
  await page.getByLabel('Full name').fill('Alex')
  await page.getByLabel('Age', { exact: true }).fill('31')
  await page.getByText('Review').click()
  await page.getByText('Confirm profile').click()
  await page.getByText('Confirmed Alex, age 31.').waitFor()
  await page.getByText('Dictation', { exact: true }).click()
  await page.getByText('Show DevTools').click()
  await page.getByText('Voxkit DevTools').waitFor()
  await page.getByText('Pause', { exact: true }).click()
  await page.getByText('Resume').click()
  await page.setViewportSize({ width: 375, height: 850 })
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.getByText('Session settings').click()
  await page.getByLabel('Listening mode').selectOption('once')
  await page.getByLabel('Listening mode').selectOption('continuous')
  await page.getByLabel('Stop after silence').selectOption('5000')
  await page.getByLabel('Stop after silence').selectOption('0')
  await page.getByLabel('Maximum duration').selectOption('60000')
  await page.getByText('Session settings').click()
  assert.equal(remote.length, 0)
  if (wav) {
    await page.getByText('Start listening').click()
    const stop = page.getByText('Stop listening')
    await stop.or(page.getByRole('alert')).first().waitFor({ timeout: 90000 })
    if (!await stop.isVisible()) throw Error(await page.getByRole('alert').first().innerText())
    await page.waitForFunction(() => document.querySelector('textarea').value.trim(), undefined, { timeout: 20000 })
    await page.getByText('Pause listening').click()
    await page.getByText('Resume listening').click()
    await stop.click()
    await page.getByText('Start listening').waitFor()
    console.log('Recognized:', (await page.getByRole('textbox', { name: 'Voice notes' }).inputValue()).slice(0,120))
    assert(await page.getByText('↓ SRT').isEnabled())
    const hold = page.getByText('Hold to talk')
    await hold.focus()
    await page.keyboard.down('Space')
    await stop.or(page.getByRole('alert')).first().waitFor({ timeout: 45000 }).catch(async error => {
      console.error(await page.locator('.capture').innerText())
      throw error
    })
    if (!await stop.isVisible()) throw Error(await page.getByRole('alert').first().innerText())
    await page.keyboard.up('Space')
    await page.getByText('Start listening').waitFor()
  }
  assert.deepEqual(errors, [])
  console.log('Playground verified')
} finally {
  await browser?.close()
  await server.close()
}
