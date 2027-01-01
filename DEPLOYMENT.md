# Deploy Voxkit to Cloudflare Pages

[Voxkit CI](https://github.com/0x0arash/voxkit/actions/workflows/ci.yml) builds and tests the sites with Bun. A separate job downloads only the verified static files and uploads them with Wrangler. Cloudflare does not need GitHub access or a build configuration.

| Site | Default project name | Build output | Optional GitHub variable |
| --- | --- | --- | --- |
| Documentation | voxkit-docs | apps/docs/out | PAGES_DOCS_PROJECT |
| Playground | voxkit-playground | apps/playground/dist | PAGES_PLAYGROUND_PROJECT |

## First deployment

1. Sign in to [Cloudflare](https://dash.cloudflare.com/) and copy the account ID from the account overview.
2. [Create a custom API token](https://dash.cloudflare.com/profile/api-tokens) with **Account → Cloudflare Pages → Edit**. Limit it to that account. See [Cloudflare's CI instructions](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/).
3. Save the token as a [GitHub Actions repository secret](https://github.com/0x0arash/voxkit/settings/secrets/actions) named `CLOUDFLARE_API_TOKEN`. Keep it out of source files, chat and public variables.
4. Check the project names above. Use two distinct names dedicated to these apps. Existing Direct Upload projects with those names on the account and production branch main will receive the new sites. To change either name, set its optional [Actions repository variable](https://github.com/0x0arash/voxkit/settings/variables/actions) before enabling deployments.
5. Add `CLOUDFLARE_ACCOUNT_ID` as an Actions **repository variable**. This enables deployments. Run **Voxkit CI** on **main**, check **Create missing Cloudflare Pages projects before deploying**, and select **Run workflow**. No npm release is triggered.
6. Open the two links in the run summary. [Cloudflare can add a suffix](https://developers.cloudflare.com/pages/get-started/direct-upload/) when a pages.dev address is taken. Check search for “validation” and open the forms result. In the playground, allow microphone access, dictate a sentence and stop. Model downloads come from the configured TinyASR host.

## Subsequent deployments

Pushes to main update production. Pull requests from branches in this repository get public previews at pr-N.<assigned-domain>. Fork and Dependabot PRs run checks without deployment. Treat branches with repository write access as trusted. Use the Cloudflare dashboard to remove previews or roll back deployments.

Changes under apps/docs update the documentation. Playground, package and React example changes update the playground. Shared build changes update both. Run Voxkit CI manually on main to redeploy both without changing any code. Leave the creation checkbox off for existing projects. Remove the account ID variable to disable deployments.

## Local checks

Run `bun install --frozen-lockfile` in the repository root. Build the docs with `bun run build:docs`, then run `bun run test:docs` or `bun run start:docs`. The search dialog loads /search.json in the browser.

Build the playground with `bun run build:playground`. Set `VOXKIT_PREVIEW=1` before running `bun run test:forms` to check the production build. Run `node scripts/pages.mjs` with Node 26 to validate both output directories against the Pages asset size limit.
