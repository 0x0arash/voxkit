# Changelog

[Automatic release history and package versions](https://github.com/0x0arash/voxkit/releases)

## 1.1.0 — unreleased

- Added `@voxkit/microphone` for shared input streams, permission checks and live device switching.
- Added pause, resume, toggle, cancel, hold-to-talk and session deadlines. Custom adapters can report speech boundaries and support pause. Exhaustive status checks should handle `paused`.
- Added typed error codes, React controls, session replay steps and a playground with live input selection and silence limits.

## 1.0.1

- All 13 package READMEs now link to the [live playground](https://voxkit-playground.pages.dev), documentation and package-specific API reference. Each package homepage opens its guide.

## 1.0.0

- Stabilized the framework-independent client, model, snapshot and session contracts. Breaking change: use @voxkit/core and individual @voxkit feature packages. The unscoped preview entry has been removed.
- Fixed duplicate cleanup when recognition fails during startup while a stop is in progress.
- Added a generated TypeScript reference and signature drift checks.
- Added Fumadocs guides, searchable API documentation, runtime benchmarks and bundle budgets.
- Prepared 13 MIT-licensed packages with local consumer verification and release checksums.

The release is staged locally. No registry publication has been performed.
