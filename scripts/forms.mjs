import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const server = await createServer({ root: 'apps/playground', server: { host: '127.0.0.1' } })
await server.listen()
let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  page.on('pageerror', e => console.error(e.message))
  await page.goto(server.resolvedUrls.local[0])
  await page.getByText('Start session').click()
  const speak = async phrase => {
    await page.getByLabel('Simulated speech').fill(phrase)
    await page.getByText('Send phrase').click()
  }
  await speak('Alex')
  await speak('bad')
  await page.getByRole('alert').waitFor()
  await speak('31')
  await speak('submit form')
  await page.getByText('Confirm profile').click()
  await page.getByText('Confirmed Alex, age 31.').waitFor()
  await page.getByText('Stop session').click()
  console.log('Voice form playground verified')
} finally {
  await browser?.close()
  await server.close()
}
