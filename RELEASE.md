# Voxkit 1.0.0 release checklist

The repository root, playground, example and documentation site are private workspaces. The 13 distributable packages are under packages/. No script in the release check publishes to a registry.

## Reproduce the candidate

1. Use the pinned Bun toolchain, Node, npm and a local Chrome installation. Run `bun install --frozen-lockfile` at the root.
2. Run `bun run release:check`. This builds the package graph, checks strict TypeScript and the public API snapshot, runs the tests, checks bundle budgets, records benchmark samples, validates tarballs and builds and tests the playground and documentation.
3. Inspect `artifacts/SHA256SUMS`. Only these 13 versioned tarballs belong to this candidate. The directory may contain older builds. The temporary consumer uses file overrides to resolve unpublished dependencies.
4. Confirm write permissions for the @voxkit organization before any release. A registry 404 does not establish ownership. Confirm the repository and license attribution are correct. This project does not reserve package names.

## Artifact checks

Use the Bun-packed tarballs produced by the release check. The working manifests use workspace references. Bun replaces these with exact package versions in the tarballs. Each artifact must include LICENSE, README.md, package.json, ESM files and declaration files. The checker verifies the local dependency graph, invokes npm pack in offline dry-run mode with scripts disabled, compares integrity hashes, and compiles an isolated consumer with all optional peer types. The runtime test first imports the core without installing optional peers.

See [First release](#first-release) for dependency order.

## Compatibility policy

The supported surface consists of the exported entry points and public TypeScript declarations in the [API reference](apps/docs/content/docs/reference.mdx). Preserve existing import paths, the meaning of session events, timing units and resource ownership for 1.x. Dist paths are implementation details. Prefer optional additions. Removing an export or requiring a new adapter method is a breaking change.

After an intentional API change, use `bun run api:update`, review the generated diff and add a Changeset. `bun run api:check` fails on declaration drift. A snapshot supplements behavioral and type tests. It cannot prove semantic compatibility.

## Scope of verification

Runtime measurements are local microbenchmarks. They do not establish recognition accuracy, network latency or cross-browser compatibility. The standard release check exercises the playground without requesting a real microphone. For an optional integration test, set VOXKIT_TEST_WAV to a spoken WAV file and run `bun run test:forms`. The latter downloads the language model if needed. Do not distribute private recordings.

## Continuous integration and provenance

Voxkit CI runs on pull requests to main, pushes to main and manual dispatch. The verification job has read-only repository access, installs the frozen Bun lockfile and runs the full local release check plus a synthetic WebRTC test. It uploads the benchmark report for 13 days. Pull requests do not receive a signing identity.

After verification on main in 0x0arash/voxkit, a separate GitHub-hosted job signs the exact tarballs in the voxkit-packages artifact using GitHub artifact attestations. The signing job does not check out code or install dependencies. CI never stages or publishes npm packages. Only the separate manual release workflow can publish. Never configure npm to trust ci.yml for releases.

Download a successful main run's voxkit-packages artifact into a fresh folder. Check SHA256SUMS and verify each .tgz with GitHub CLI, substituting the run's full commit SHA and the actual filename.

```sh
gh attestation verify voxkit-1.0.0.tgz --repo 0x0arash/voxkit --signer-workflow 0x0arash/voxkit/.github/workflows/ci.yml --source-ref refs/heads/main --source-digest COMMIT_SHA --deny-self-hosted-runners
```

## First release

The only npm scope is **@voxkit**. There is no unscoped package. Run commands from the repository root with npm 11.20 or newer and Node 26.

### 1. Prepare locally

Run `npm whoami` and `bun run npm:access` to confirm the signed-in account and organization role. Run `bun install --frozen-lockfile` and `bun run bootstrap:pack`. This produces 13 local 1.0.0-rc.0 archives with matching prerelease dependencies, without contacting npm to publish. Inspect the files under artifacts/bootstrap, including SHA256SUMS.

| Order | npm package | Local candidate filename |
| --- | --- | --- |
| 1 | @voxkit/core | voxkit-core-1.0.0-rc.0.tgz |
| 2 | @voxkit/activity | voxkit-activity-1.0.0-rc.0.tgz |
| 3 | @voxkit/captions | voxkit-captions-1.0.0-rc.0.tgz |
| 4 | @voxkit/commands | voxkit-commands-1.0.0-rc.0.tgz |
| 5 | @voxkit/forms | voxkit-forms-1.0.0-rc.0.tgz |
| 6 | @voxkit/input | voxkit-input-1.0.0-rc.0.tgz |
| 7 | @voxkit/search | voxkit-search-1.0.0-rc.0.tgz |
| 8 | @voxkit/tinyasr | voxkit-tinyasr-1.0.0-rc.0.tgz |
| 9 | @voxkit/devtools | voxkit-devtools-1.0.0-rc.0.tgz |
| 10 | @voxkit/react | voxkit-react-1.0.0-rc.0.tgz |
| 11 | @voxkit/react-hook-form | voxkit-react-hook-form-1.0.0-rc.0.tgz |
| 12 | @voxkit/testing | voxkit-testing-1.0.0-rc.0.tgz |
| 13 | @voxkit/webrtc | voxkit-webrtc-1.0.0-rc.0.tgz |

### 2. Create the names only when ready to go public

**Publishing a release candidate makes its code public.** npm requires an existing package before trusted publishing can be configured. Even staging a new name creates a public placeholder. Do not run this step while keeping the names unpublished.

Publish the candidate for each package in the table's order. The following is the first package only. Substitute each remaining filename, approve npm's MFA prompt and verify the version and tag before moving to the next package. Stop on any error. Skip an existing candidate only after checking ownership and contents.

```sh
npm publish ./artifacts/bootstrap/voxkit-core-1.0.0-rc.0.tgz --registry=https://registry.npmjs.org/ --access public --tag next --ignore-scripts --provenance=false
npm view @voxkit/core dist-tags --registry=https://registry.npmjs.org/
```

These are working prereleases under the next tag. They lack npm build provenance because the first upload is local. Never upload the stable 1.0.0 files this way. Once all 13 are registered, run `bun run npm:access` again to check write grants.

### 3. Connect npm to GitHub

Within two days of the intended stable release, open each package on npmjs.com, select **Settings → Trusted publishing → GitHub Actions** and enter the following values. Complete MFA as requested. New configurations expire without a successful first publication within two days.

| Setting | Value |
| --- | --- |
| Organization or user | 0x0arash |
| Repository | voxkit |
| Workflow filename | release.yml |
| Environment | npm |
| Direct npm publish | Enabled |
| Manage dist-tags | Leave disabled |

Alternatively, configure each name using the CLI. This command changes trust settings. Replace @voxkit/core with each remaining package name.

```sh
npm trust github @voxkit/core --repo 0x0arash/voxkit --file release.yml --env npm --allow-publish
npm trust list @voxkit/core
```

Verify all 13 trust records on npm. Do not add an NPM_TOKEN secret. The workflow has no token fallback. Do not grant trust to ci.yml.

### 4. Check and release manually

1. Wait for a successful **Voxkit CI** run for the exact main commit. If its artifacts have expired, run CI again.
2. Open [npm release](https://github.com/0x0arash/voxkit/actions/workflows/release.yml), choose **Run workflow**, select main and keep **check** selected. Leave confirmation blank. Review the summary. Initialize means a missing public package. Skip means the exact version and integrity already match. Publish means a pending version. Check mode never publishes and cannot prove that npm has accepted your trust settings.
3. Only when ready to publish publicly, dispatch the same workflow with **publish** and the full SHA from `git rev-parse origin/main` after fetching main. Review and approve the protected npm environment as 0x0arash. Only main branch deployments are allowed. The designated owner may approve their own manual run. Administrator bypass is disabled.
4. The publish job rechecks main and all approved hashes before using npm OIDC and --provenance in dependency order. A missing package, conflicting version or invalid attestation blocks publication. npm updates are not atomic. If a later upload fails, resolve the issue and retry the same commit with the same CI archives. Already published identical versions are skipped. Verify the latest tags and provenance badges on npm.

[Trusted publishing](https://docs.npmjs.com/trusted-publishers/) · [npm trust prerequisites](https://docs.npmjs.com/cli/v11/commands/npm-trust/) · [Staged publishing](https://docs.npmjs.com/staged-publishing/)
