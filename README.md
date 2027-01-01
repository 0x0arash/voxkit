# Voxkit

Framework-independent speech recognition sessions with optional React and TinyASR adapters. Version 1.0.0 is staged locally for npm.

| Entry | Purpose | Peer dependencies |
| --- | --- | --- |
| `@voxkit/core` | Session lifecycle, subscriptions, model management | None |
| `@voxkit/react` | Provider and external store hooks | React 18+ |
| `@voxkit/tinyasr` | Browser microphone and file transcription | tinyasr-web ^0.5.2 |
| `@voxkit/activity` | Speech boundaries and level subscriptions | None |
| `@voxkit/captions` | Timed cues, seeking and subtitle export | None |
| `@voxkit/webrtc` | WebRTC VAD for PCM or browser capture | @ozymandiasthegreat/vad ^2.0.7 |
| `@voxkit/forms` | Typed field navigation, parsing and validation | None |
| `@voxkit/react-hook-form` | Nested paths and host validation | react-hook-form ^7.55.0 |
| `@voxkit/testing` | Deterministic recognition and activity fixtures | None |
| `@voxkit/devtools` | Inspector store and browser panel | None |
| `@voxkit/devtools/react` | React DevTools panel | React 18+ |

## Documentation and release checks

Run `bun install --frozen-lockfile` and `bun run docs` to browse the Fumadocs site. Use `bun run build:docs` and `bun run start:docs` for a production preview. The site includes [setup](apps/docs/content/docs/index.mdx), [API signatures](apps/docs/content/docs/reference.mdx) and [performance measurements](apps/docs/content/docs/performance.mdx).

Run `bun run bench` for a JSON runtime report, `bun run api:check` to detect public declaration changes and `bun run release:check` for the complete local verification. See the [release checklist](RELEASE.md), [changelog](CHANGELOG.md) and [MIT license](LICENSE).

| `@voxkit/input` | Dictation and cursor helpers | None |
| `@voxkit/search` | Voice search | None |
| `@voxkit/commands` | Typed commands | None |

## Try the local package

Run `bun install --frozen-lockfile` and `bun run playground` for the live microphone playground. For Vite development add `optimizeDeps: { exclude: ['tinyasr-web'] }` to preserve worker and WASM asset URLs. Use localhost or HTTPS.

## Speech playground and diagnostics in v0.5

Choose Dictation, Voice form or Commands. Start listening downloads the selected TinyASR model if needed and requests microphone permission. A single stream feeds recognition and WebRTC activity detection. Stop listening releases the tracks and flushes captions. Download VTT or SRT for the current session. Dictation notes persist across sessions until cleared. Choose English for the sample command and form phrases. The optional DevTools panel starts collecting events when opened.

Use createVoiceMock and createActivityMock in tests. Connect createVoiceInspector to any real or test client for timed, bounded diagnostics. [Testing and DevTools guide](apps/docs/content/docs/testing.mdx).

## Bun workspaces

All 13 packages use the @voxkit scope. Install each package that you import. Start with `bun add @voxkit/core @voxkit/tinyasr tinyasr-web` for browser transcription. For hooks add `@voxkit/react` and React.

- packages/ contains 13 independently buildable ESM workspaces with declarations and explicit dependency references.
- apps/docs/ contains the [form guide](apps/docs/content/docs/forms.mdx). apps/playground/ runs the [React example](examples/react-vite/Profile.tsx).
- tooling/typescript/ holds strict shared settings. tooling/build/ packs and tests the artifacts. benchmarks/ checks package and consumer bundles.
- Run `bun run test:packages` to create all tarballs under artifacts/ and verify them in a temporary consumer. Before public release, merge the map in artifacts/local-dependencies.json into both dependencies and overrides in a separate local Bun app, then run bun install there. The generated paths refer to this checkout.
- Run `bun run changeset` to describe a future release. Preview combined notes with `bun run changelog`. See the [release guide](RELEASE.md) and [published changelogs](https://github.com/0x0arash/voxkit/releases).

## Voice forms in v0.4

Use createVoiceForm from @voxkit/forms for any form store. React applications can combine useVoiceForm from @voxkit/react and reactHookForm from @voxkit/react-hook-form. Field paths and parser outputs are checked against the host types. Validation runs before auto-advance and submission requires explicit confirmation. [Read the API guide](apps/docs/content/docs/forms.mdx).

## Framework-independent usage

```ts
import { createVoice } from '@voxkit/core'
import { tinyasr } from '@voxkit/tinyasr'

const voice = createVoice(tinyasr({ language: 'en' }))
const unsubscribe = voice.subscribe(() => {
  const { status, text, partial, error } = voice.getSnapshot()
  console.log(status, text, partial, error)
})

// Call from user actions, handling rejected permission or network requests.
async function start() { await voice.start() }
async function stop() { await voice.stop() }
async function teardown() {
  unsubscribe()
  await voice.dispose()
}
```

Share one client per active language and input. Concurrent starts on that client share a session. Stop flushes the last words. Await stop before restarting. Each new session resets the transcript. Subscriptions observe state without owning the microphone. A browser permission prompt may need to resolve before teardown completes.

## React

```tsx
'use client'
import { useState } from 'react'
import { createVoice } from '@voxkit/core'
import { tinyasr } from '@voxkit/tinyasr'
import { VoiceProvider, useVoiceClient, useVoice } from '@voxkit/react'

export function App() {
  const [client] = useState(() => createVoice(tinyasr({ language: 'en' })))
  return <VoiceProvider client={client}><Dictate /></VoiceProvider>
}

function Dictate() {
  const client = useVoiceClient()
  const { status, text, partial, error } = useVoice()
  const active = status === 'listening'
  return <>
    <button disabled={status === 'starting' || status === 'stopping'}
      onClick={() => void (active ? client.stop() : client.start()).catch(console.error)}>
      {active ? 'Stop' : 'Dictate'}
    </button>
    <p dir="auto">{text} <em>{partial}</em></p>
    {error && <p role="alert">{error.message}</p>}
  </>
}
```

For narrow subscriptions use `useVoice(s => s.status)` or `useVoiceModel(s => s.progress)`. Return primitives or stable references. The provider disposes its client on unmount. Set `disposeOnUnmount={false}` when managing lifetime externally.

## Voice interactions in v0.2

Start a mode from a user gesture. One client accepts one active mode so dictation cannot accidentally trigger a command. Await the current mode's stop before switching. Stop keeps the final flush. Dispose ignores late results and cancels pending work. Call dispose on teardown for each framework-independent controller. React hooks handle disposal automatically.

### Framework-independent controllers

```ts
import { createVoiceCommands } from '@voxkit/commands'
import { createVoiceInput, textField } from '@voxkit/input'
import { createVoiceSearch } from '@voxkit/search'

// Use the voice client above.
const field = document.querySelector('textarea')!
const dictation = createVoiceInput(voice, textField(() => field))
const commands = createVoiceCommands(voice, {
  'open settings': () => console.log('settings'),
  'open :page': ({ page }) => console.log(page),
  'search for :query*': ({ query }) => console.log(query),
})
const search = createVoiceSearch(voice, {
  debounce: 150,
  onPreview: (query, signal) => console.log('preview', query, signal.aborted),
  onSearch: (query, signal) => console.log('committed', query, signal.aborted),
})

async function switchToSearch() {
  await dictation.stop()
  await commands.stop()
  await search.start()
}
```

The same factories are available through `@voxkit/input`, `@voxkit/commands` and `@voxkit/search`.

### React controls

Render inside the provider from the example above.

```tsx
import { useRef, useState } from 'react'
import { textField } from '@voxkit/input'
import { useVoiceInput, useVoiceCommands, useVoiceSearch, useVoice } from '@voxkit/react'

function Tools() {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [note, setNote] = useState('')
  const [query, setQuery] = useState('')
  const input = useVoiceInput(textField(() => ref.current, setNote))
  const commands = useVoiceCommands({
    'find :term*': ({ term }) => setQuery(term),
  })
  const search = useVoiceSearch({ onPreview: setQuery, onSearch: setQuery })
  const status = useVoice(s => s.status)
  return <>
    <textarea ref={ref} value={note} onChange={e => setNote(e.target.value)} />
    <output>{query}</output>
    {Object.entries({ input, commands, search }).map(([name, mode]) =>
      <button key={name}
        disabled={mode.active ? status === 'stopping' : !['idle', 'error'].includes(status)}
        onClick={() => void (mode.active ? mode.stop() : mode.start()).catch(console.error)}>
        {mode.active ? 'Stop' : name}
      </button>
    )}
  </>
}
```

- **Input** reads the current selection on each commit. Use a stable field reference. For custom editors supply read and write functions using UTF-16 offsets in { value, start, end }. Choose insert (default), append or replace. Replace overwrites the field once per session. Render interim speech separately with `useVoice(s => s.partial)`.
- **Commands** match each new finalized segment once. Adapters should emit append-only cumulative finals with one command per segment. Literals ignore case and trailing sentence punctuation. Use :page for one word and :query* for one or more words at the end. Captures preserve case and are strings. A literal scores two, a single capture one, and a rest capture zero. Highest score wins, then declaration order. Use createCommandMatcher to test phrases without a microphone. Changing the React command keys replaces the controller.
- **Search** previews the full draft after 200 ms by default. Each distinct cumulative final submits immediately. Pass the supplied signal to fetch, handle cancellation and check signal.aborted before applying asynchronous results. Stop cancels previews and lets a final request finish. Dispose cancels both.

## Speech activity and live captions in v0.3

### Standalone activity

Install `bun add @ozymandiasthegreat/vad@2.0.7` to use the optional WebRTC adapter. It loads a small WASM classifier on start. No transcription engine, language pack or React dependency is needed.

```ts
import { createVoiceActivity } from '@voxkit/activity'
import { webRTCActivity } from '@voxkit/webrtc'

const activity = createVoiceActivity(webRTCActivity({ mode: 2 }), {
  minSpeechMs: 80,
  silenceMs: 400,
  levelIntervalMs: 80,
  onSpeechStart: ms => console.log('speech started', ms),
  onSpeechEnd: ({ start, end }) => console.log('speech duration', end - start),
})
const off = activity.subscribe(() => {
  const { speaking, level, error } = activity.getSnapshot()
  console.log(speaking, level, error)
})
// Start from a user gesture. On teardown call off() and await activity.dispose().
```

Call `await activity.start()` and `await activity.stop()` to control capture. Speech segment boundaries are milliseconds on the processed frame clock. The end excludes the configured trailing silence. Level is normalized RMS. WebRTC mode ranges from 0 to 3, with higher values rejecting more sounds. Classification can mistake other sounds for speech. This detector observes speech independently of TinyASR and does not gate recognition.

Browser capture requires a secure context, AudioWorklet, a 16 kHz AudioContext and a policy allowing blob worklet scripts. For a custom source, implement ActivityAdapter or call `await createWebRTCDetector(2)` from @voxkit/webrtc and pass exactly 320 mono Float32 samples per process call at 16 kHz. Dispose the detector after use.

### Shared capture and subtitles

```ts
import { createVoice } from '@voxkit/core'
import { createVoiceActivity } from '@voxkit/activity'
import { createLiveCaptions, exportCaptions } from '@voxkit/captions'
import { tinyasr } from '@voxkit/tinyasr'
import { webRTCActivity } from '@voxkit/webrtc'

async function begin(stream: MediaStream) {
  const voice = createVoice(tinyasr({ language: 'en', stream }))
  const activity = createVoiceActivity(webRTCActivity({ stream }))
  const captions = createLiveCaptions(voice, { maxChars: 42, maxSeconds: 6 })
  captions.connect()
  const off = captions.subscribe(() => {
    const { cues, partial } = captions.getSnapshot()
    console.log(cues.at(-1)?.text, partial)
  })
  async function finish() {
    try {
      await Promise.all([voice.stop(), activity.stop()])
      return exportCaptions(captions.getSnapshot().cues, 'vtt')
    } finally {
      off()
      captions.dispose()
    }
  }
  try {
    await Promise.all([voice.start(), activity.start()])
    return finish
  } catch (error) {
    await finish()
    throw error
  }
}
```

Pass the same microphone or media stream to both adapters. The caller owns the stream and stops its tracks after use. Start times can differ during model loading. Preload the model before playback if needed.

Captions observe any recognition mode and never control capture. Connect before starting. Each final batch creates one or more immutable cues. Interim words appear only in draft. Changing the client or React segmentation settings starts a new observer without replaying prior batches. For a rolling view set maxCues. Omit that limit for full SRT or VTT exports. Only retained cues are exported.

Timed words use **seconds**. For existing recordings call `segmentCaptions(transcript.words)` then `captionAt(cues, media.currentTime)` to find the active cue and word. Custom recognition adapters pass current draft words as the second argument to partial and only newly committed words as the second argument to final. Text-only adapters still expose text and partial, without invented timestamps.

### React observers

```tsx
import type { VoiceActivity } from '@voxkit/activity'
import { useLiveCaptions, useVoiceActivity } from '@voxkit/react'

function Subtitles({ activity }: { activity: VoiceActivity }) {
  const speaking = useVoiceActivity(activity, s => s.speaking)
  const { cues, partial } = useLiveCaptions({ maxCues: 2 })
  return <section data-speaking={speaking} dir="auto">
    {cues.map((cue, i) => <div key={cue.start + '-' + i}>{cue.text}</div>)}
    <em>{partial}</em>
  </section>
}
```

Use inside VoiceProvider for captions. The activity hook also works independently outside the provider. Keep the activity client stable and dispose it in its owner. The hooks unsubscribe on unmount.

## Model lifecycle

- `await voice.model.check()` checks whether the engine can reuse a loaded or cached pack. This does not guarantee offline access to worker assets.
- `await voice.model.download()` preloads the selected model. Subscribe through `voice.model.subscribe` or React for progress from 0 to 1. Concurrent requests share work. Cancellation resolves false. Other failures reject.
- `voice.model.cancel()` cancels explicit preload. Starting directly also loads missing assets and refreshes cache status after startup. Use explicit preload for download progress.
- `languages` and `Language` from `@voxkit/tinyasr` list accepted tags, including script and regional variants. Select a language when creating the client.
- `await transcribe(file, { language: 'en' })` from the same entry returns text, timed words, SRT and VTT. The engine also accepts URLs, audio buffers and 16 kHz mono Float32Array samples.

The runtime loads dynamically. By default the browser fetches model assets from Hugging Face and processes the audio locally. Model downloads can be tens of MB. Use `configureTinyASR({ modelBase, wasmBase, threads })` before initialization for custom hosting. Config and workers are shared across TinyASR clients. Stop all clients before calling `releaseTinyASR()` to release the shared engine or `clearTinyASRCache()` to also remove all cached packs. Recheck model state after clearing.

## Custom adapters

Implement `VoiceAdapter` for another engine. Its `open` receives an abort signal, a replaceable partial, a cumulative final transcript callback and a runtime error callback. Return a session with asynchronous start and stop. Release resources even if startup fails. Other UI frameworks can subscribe to the core directly via subscribe and getSnapshot.

## Development

- `bun run check` checks strict types including tests.
- `bun run test:activity` checks Chrome with a local oscillator and a caller-owned stream.
- `bun run test` builds all workspace references and runs the suite against public imports.
- `bun run test:forms` checks the playground controls in Chrome. Set VOXKIT_TEST_WAV to a spoken WAV file to test the actual English model through Chrome’s test microphone. Set VOXKIT_PREVIEW=1 after bun run build:playground to test the production build.
- `bun run test:browser` uses Node, Chrome and a simulated microphone. It downloads the English model and checks lazy loading and session lifecycle. It does not measure accuracy.
- `bun run size` builds ESM and declarations, measures minified gzip entry sizes excluding peers and enforces per-package budgets.

Rendering and styling are up to the application.

## Experimental English fast start

Pass `instant: true` to `tinyasr` for the English Spark model while the full pack downloads. Default is false. On this Windows setup direct browser requests for spark-en.tzf.bin returned HTTP 204 despite the local server serving the complete file to Node. `bun run test:spark` verifies playback through the real engine with Playwright forwarding that file. No request interception is included in the library. Use the default full model if your browser also receives empty responses.
