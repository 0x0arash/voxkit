# Voxkit

Framework-independent speech recognition sessions with optional React and TinyASR adapters. Local development preview of v0.1.0.

| Entry | Purpose | Peer dependencies |
| --- | --- | --- |
| `voxkit` | Session lifecycle, subscriptions, model management | None |
| `voxkit/react` | Provider and external store hooks | React 18+ |
| `voxkit/tinyasr` | Browser microphone and file transcription | tinyasr-web ^0.5.2 |

## Try the local package

Run `bun install`, then `bun pm pack`. In a React app, run `bun add /path/to/voxkit-0.1.0.tgz tinyasr-web@0.5.2`. For Vite development add `optimizeDeps: { exclude: ['tinyasr-web'] }` to preserve worker and WASM asset URLs. Use localhost or HTTPS.

## Framework-independent usage

```ts
import { createVoice } from 'voxkit'
import { tinyasr } from 'voxkit/tinyasr'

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
import { createVoice } from 'voxkit'
import { tinyasr } from 'voxkit/tinyasr'
import { VoiceProvider, useVoiceClient, useVoice } from 'voxkit/react'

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

## Model lifecycle

- `await voice.model.check()` checks whether the engine can reuse a loaded or cached pack. This does not guarantee offline access to worker assets.
- `await voice.model.download()` preloads the selected model. Subscribe through `voice.model.subscribe` or React for progress from 0 to 1. Concurrent requests share work. Cancellation resolves false. Other failures reject.
- `voice.model.cancel()` cancels explicit preload. Starting directly also loads missing assets and refreshes cache status after startup. Use explicit preload for download progress.
- `languages` and `Language` from `voxkit/tinyasr` list accepted tags, including script and regional variants. Select a language when creating the client.
- `await transcribe(file, { language: 'en' })` from the same entry returns text, timed words, SRT and VTT. The engine also accepts URLs, audio buffers and 16 kHz mono Float32Array samples.

The runtime loads dynamically. By default the browser fetches model assets from Hugging Face and processes the audio locally. Model downloads can be tens of MB. Use `configureTinyASR({ modelBase, wasmBase, threads })` before initialization for custom hosting. Config and workers are shared across TinyASR clients. Stop all clients before calling `releaseTinyASR()` to release the shared engine or `clearTinyASRCache()` to also remove all cached packs. Recheck model state after clearing.

## Custom adapters

Implement `VoiceAdapter` for another engine. Its `open` receives an abort signal, a replaceable partial, a cumulative final transcript callback and a runtime error callback. Return a session with asynchronous start and stop. Release resources even if startup fails. Other UI frameworks can subscribe to the core directly via subscribe and getSnapshot.

## Development

- `bun run check` checks strict types including tests.
- `bun test` runs lifecycle, language parity and React tests.
- `bun run test:browser` uses Node, Chrome and a simulated microphone. It downloads the English model and checks lazy loading and session lifecycle. It does not measure accuracy.
- `bun run size` builds ESM and declarations, measures minified gzip entry sizes excluding peers and enforces a 5 KiB core budget.

This release covers the speech engine and adapters. Voice input editing, commands, search, captions UI and form integration are future work.

## Experimental English fast start

Pass `instant: true` to `tinyasr` for the English Spark model while the full pack downloads. Default is false. On this Windows setup direct browser requests for spark-en.tzf.bin returned HTTP 204 despite the local server serving the complete file to Node. `bun run test:spark` verifies playback through the real engine with Playwright forwarding that file. No request interception is included in the library. Use the default full model if your browser also receives empty responses.
