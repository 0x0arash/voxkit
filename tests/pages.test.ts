import { expect, test } from 'bun:test'
import { targets } from '../scripts/pages.mjs'

test('Pages only deploys affected applications', () => {
  expect(targets(['README.md', 'RELEASE.md'])).toEqual([])
  expect(targets(['apps/docs/content/docs/index.mdx'])).toEqual(['docs'])
  expect(targets(['packages/core/src/index.ts', 'apps/playground/main.tsx'])).toEqual(['playground'])
  expect(targets(['apps/docs/app/layout.tsx', 'examples/react-vite/Profile.tsx'])).toEqual(['docs', 'playground'])
  expect(targets(['bun.lock'])).toEqual(['docs', 'playground'])
})

test('Cloudflare deployment stays separate from verification and npm publishing', async () => {
  const workflow = Bun.YAML.parse(await Bun.file('.github/workflows/ci.yml').text()) as {
    jobs: Record<'pages' | 'verify', { needs?: string; if: string; steps: { uses?: string }[] }>
  }
  const job = workflow.jobs.pages
  expect(job.needs).toBe('verify')
  expect(job.if).toContain("vars.CLOUDFLARE_ACCOUNT_ID != ''")
  expect(job.if).toContain('github.event.pull_request.head.repo.full_name == github.repository')
  expect(job.if).toContain("github.ref == 'refs/heads/main'")
  expect(job.steps.some(step => step.uses?.startsWith('actions/checkout'))).toBe(false)
  expect(JSON.stringify(workflow.jobs.verify)).not.toContain('CLOUDFLARE_API_TOKEN')
})
