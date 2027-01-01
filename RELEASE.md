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
