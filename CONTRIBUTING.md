# Working on Voxkit

Install dependencies with `bun install --frozen-lockfile` and build the workspaces with `bun run build`. Run `bun run playground` for the microphone demo or `bun run docs` for the documentation site.

[Deploy the docs and playground to Cloudflare Pages](DEPLOYMENT.md)

## Playground

Choose Dictation, Voice form or Commands. Start listening downloads the selected TinyASR model if needed and requests microphone permission. A single stream feeds recognition and WebRTC activity detection. Stop listening releases the tracks and flushes captions. Download VTT or SRT for the current session. Dictation notes persist across sessions until cleared. Choose English for the sample command and form phrases. The optional DevTools panel starts collecting events when opened.

## Checks

- `bun run check` checks strict types including tests.
- `bun run test:activity` checks Chrome with a local oscillator and a caller-owned stream.
- `bun run test` builds all workspace references and runs the suite against public imports.
- `bun run test:forms` checks the playground controls in Chrome. Set VOXKIT_TEST_WAV to a spoken WAV file to test the actual English model through Chrome’s test microphone. Set VOXKIT_PREVIEW=1 after bun run build:playground to test the production build.
- `bun run test:browser` uses Node, Chrome and a simulated microphone. It downloads the English model and checks lazy loading and session lifecycle. It does not measure accuracy.
- `bun run size` builds ESM and declarations, measures minified gzip entry sizes excluding peers and enforces per-package budgets.
- `bun run test:spark` checks the experimental English fast start with Playwright forwarding the model file.
- `bun run api:check` checks public declarations.
- `bun run release:check` runs the full local release suite.

Use `bun run changeset` to describe package changes. See the [release guide](RELEASE.md) for versioning and publishing.
