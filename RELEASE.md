# Voxkit 1.0.0 release checklist

The repository root, playground, example and documentation site are private workspaces. The 14 distributable packages are under packages/. No script in the release check publishes to a registry.

## Reproduce the candidate

1. Use the pinned Bun toolchain, Node, npm and a local Chrome installation. Run `bun install --frozen-lockfile` at the root.
2. Run `bun run release:check`. This builds the package graph, checks strict TypeScript and the public API snapshot, runs the tests, checks bundle budgets, records benchmark samples, validates tarballs and builds and tests the playground and documentation.
3. Inspect `artifacts/SHA256SUMS`. Only these 14 versioned tarballs belong to this candidate. The directory may contain older builds. The temporary consumer uses file overrides to resolve unpublished dependencies.
4. Confirm registry access for the unscoped name and write permissions for the @voxkit organization before any release. A registry 404 does not establish ownership. Confirm the repository and license attribution are correct. This project does not reserve package names.

## Artifact checks

Use the Bun-packed tarballs produced by the release check. The working manifests use workspace references. Bun replaces these with exact package versions in the tarballs. Each artifact must include LICENSE, README.md, package.json, ESM files and declaration files. The checker verifies the local dependency graph, invokes npm pack in offline dry-run mode with scripts disabled, compares integrity hashes, and compiles an isolated consumer with all optional peer types. The runtime test first imports the core without installing optional peers.

The dependency order for a future authorized release is:

1. @voxkit/core
2. @voxkit/activity, @voxkit/captions, @voxkit/commands, @voxkit/input, @voxkit/search, @voxkit/forms and @voxkit/tinyasr
3. @voxkit/webrtc, @voxkit/react-hook-form, @voxkit/react, @voxkit/devtools and @voxkit/testing
4. voxkit

Check each dependency version is available before releasing dependents. Do not use the private root manifest or include earlier tarballs.

## Compatibility policy

The supported surface consists of the exported entry points and public TypeScript declarations in the [API reference](apps/docs/content/docs/reference.mdx). Preserve existing import paths, the meaning of session events, timing units and resource ownership for 1.x. Dist paths are implementation details. Prefer optional additions. Removing an export or requiring a new adapter method is a breaking change.

After an intentional API change, use `bun run api:update`, review the generated diff and add a Changeset. `bun run api:check` fails on declaration drift. A snapshot supplements behavioral and type tests. It cannot prove semantic compatibility.

## Scope of verification

Runtime measurements are local microbenchmarks. They do not establish recognition accuracy, network latency or cross-browser compatibility. The standard release check exercises the playground without requesting a real microphone. For an optional integration test, set VOXKIT_TEST_WAV to a spoken WAV file and run `bun run test:forms`. The latter downloads the language model if needed. Do not distribute private recordings.

## Continuous integration and provenance

Voxkit CI runs on pull requests to main, pushes to main and manual dispatch. The verification job has read-only repository access, installs the frozen Bun lockfile and runs the full local release check plus a synthetic WebRTC test. It uploads the benchmark report for 14 days. Pull requests do not receive a signing identity.

After verification on main in 0x0arash/voxkit, a separate GitHub-hosted job signs the exact tarballs in the voxkit-packages artifact using GitHub artifact attestations. The signing job does not check out code or install dependencies. The repository contains no npm publishing or staging step. Never configure npm to trust ci.yml for releases.

Download a successful main run's voxkit-packages artifact into a fresh folder. Check SHA256SUMS and verify each .tgz with GitHub CLI, substituting the run's full commit SHA and the actual filename.

```sh
gh attestation verify voxkit-1.0.0.tgz --repo 0x0arash/voxkit --signer-workflow 0x0arash/voxkit/.github/workflows/ci.yml --source-ref refs/heads/main --source-digest COMMIT_SHA --deny-self-hosted-runners
```

## npm access and future registry provenance

Run `bun run npm:access` from an authenticated terminal. It checks npm identity, organization membership, grants and version visibility. It exits nonzero for missing credentials, unresolved permissions or existing candidate versions. An unpublished name has no package-level grant to verify. The unscoped voxkit name is independent of the organization. Confirm MFA and any organization policy before a release.

Every package declares public access and provenance. GitHub build attestations do not create an npm provenance badge. Registry provenance needs an actual release in a supported CI context. When separately authorized, plan a dedicated, reviewed publishing workflow with its own protected environment and the minimum permissions for OIDC. Verify bootstrap requirements for unpublished packages against npm at that time. Configure trust separately per package close to the intended release. New configurations expire after two days without a successful publication. Do not use the CI attestation workflow as a trusted publisher.

- [npm organization roles](https://docs.npmjs.com/organization-roles-and-permissions/)
- [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
- [GitHub artifact attestations](https://github.com/actions/attest)
