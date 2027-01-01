# Testing and DevTools

The optional imports are `voxkit/testing`, `voxkit/devtools` and `voxkit/devtools/react`. Direct scoped equivalents are `@voxkit/testing`, `@voxkit/devtools` and `@voxkit/devtools/react`. Neither tool is exported by the main entry. No global speech or timer APIs are replaced.

## Deterministic recognition

```ts
import { createVoiceMock, createActivityMock } from 'voxkit/testing'
import { createVoiceCommands } from 'voxkit'
import { createVoiceInspector } from 'voxkit/devtools'

const mock = createVoiceMock()
const mic = createActivityMock({ silenceMs: 200 })
const inspector = createVoiceInspector(mock.client, {
  now: mock.now, activity: mic.activity, limit: 40,
})
inspector.connect()
const visited: string[] = []
const commands = createVoiceCommands(mock.client, {
  'open :page': ({ page }) => visited.push(page),
}, inspector.command)

await commands.start()
await mic.activity.start()
mic.speech(300)
await mock.replay([
  { type: 'partial', text: 'open', afterMs: 80 },
  { type: 'speak', text: 'open settings', afterMs: 220 },
])
mic.silence(200)
console.log(visited, inspector.getSnapshot().firstFinalMs) // ['settings'], 300
await commands.stop()
await mic.activity.dispose()
inspector.dispose()
```

Use mock.client with VoiceProvider or framework-independent controllers. A mock can drive a single active session. The adapter is exposed for custom client setup. Use either the built-in client or your own. The start and stop replay steps refer to the built-in client.

- `partial(text, words?)` replaces the draft. `speak(text, words?)` appends a phrase. `final(text, words?)` sets the complete committed transcript. Pass only new words with each final batch, with times in seconds.
- `failNextStart()` rejects the next open with a permission error. Pass a custom Error to change the failure. `error(error)` simulates failure during capture. An error replay step also waits for cleanup.
- Pass cached, download or flush options to control the initial model cache, asynchronous progress and final text on stop.
- Replay advances a local millisecond clock without sleeping. Pass a timer advancement callback as the second argument to replay for debounce tests. The clock does not change system timers. Activity uses its own frame time.
- A mock requires an active session before emitting speech. Await the start operation first. The mock does not measure recognition accuracy.

## Inspecting a real client

```ts
import { createVoiceInspector, mountDevtools } from 'voxkit/devtools'

const inspector = createVoiceInspector(client)
inspector.connect()
const unmount = mountDevtools(document.getElementById('tools')!, inspector)
// During teardown
unmount()
inspector.dispose()
```

The external store exposes subscribe, getSnapshot and getServerSnapshot. Connect before starting to measure startup. First draft and final times are measured from listening and include time spent waiting for the speaker. Supply the activity client for speech and audio levels. Pass inspector.command to createVoiceCommands as its third argument or useVoiceCommands as its second for matched patterns and misses.

History defaults to 80 events. Speech and raw error messages are omitted unless includeText is true. Command patterns are visible, so keep private values out of pattern literals. Use clear to drop event history. Pause freezes the view and skips events until resume. Disconnecting does not stop recognition. No raw audio is collected by the inspector.

## React

```tsx
import { lazy, Suspense } from 'react'

const Tools = lazy(async () => ({
  default: (await import('voxkit/devtools/react')).VoiceDevtools,
}))

// Within your component
return import.meta.env.DEV
  ? <Suspense fallback={null}><Tools client={client} /></Suspense>
  : null
```

The example uses Vite's development flag. Use the equivalent build-time condition for other bundlers. The component connects and disposes its own inspector. Pass a stable onInspector callback to receive the instance and null on cleanup. The playground loads its optional panel when opened, even in preview builds.
