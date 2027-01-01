# Voxkit

Framework-independent speech recognition sessions with optional React and TinyASR adapters. Local development preview of v0.2.0.

| Entry | Purpose | Peer dependencies |
| --- | --- | --- |
| `voxkit` | Session lifecycle, subscriptions, model management | None |
| `voxkit/react` | Provider and external store hooks | React 18+ |
| `voxkit/tinyasr` | Browser microphone and file transcription | tinyasr-web ^0.5.2 |

## Try the local package

Run `bun install`, then `bun pm pack`. In a React app, run `bun add /path/to/voxkit-0.2.0.tgz tinyasr-web@0.5.2`. For Vite development add `optimizeDeps: { exclude: ['tinyasr-web'] }` to preserve worker and WASM asset URLs. Use localhost or HTTPS.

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

## Voice interactions in v0.2

Start a mode from a user gesture. One client accepts one active mode so dictation cannot accidentally trigger a command. Await the current mode's stop before switching. Stop keeps the final flush. Dispose ignores late results and cancels pending work. Call dispose on teardown for each framework-independent controller. React hooks handle disposal automatically.

### Framework-independent controllers

```ts
import { createVoiceCommands, createVoiceInput, createVoiceSearch, textField } from 'voxkit'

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

The same factories are available through `voxkit/input`, `voxkit/commands` and `voxkit/search`.

### React controls

Render inside the provider from the example above.

```tsx
import { useRef, useState } from 'react'
import { textField } from 'voxkit'
import { useVoiceInput, useVoiceCommands, useVoiceSearch, useVoice } from 'voxkit/react'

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

Captions UI and form integration are future work.

## Experimental English fast start

Pass `instant: true` to `tinyasr` for the English Spark model while the full pack downloads. Default is false. On this Windows setup direct browser requests for spark-en.tzf.bin returned HTTP 204 despite the local server serving the complete file to Node. `bun run test:spark` verifies playback through the real engine with Playwright forwarding that file. No request interception is included in the library. Use the default full model if your browser also receives empty responses.
