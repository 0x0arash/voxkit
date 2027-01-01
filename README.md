# Voxkit

**On-device speech recognition for TypeScript apps.** Transcribe microphone input and audio files in the browser, then use the transcript for dictation, voice commands, search, forms or live captions.

[Getting started](apps/docs/content/docs/index.mdx) · [React](apps/docs/content/docs/react.mdx) · [Examples](examples/README.md) · [API reference](apps/docs/content/docs/reference.mdx) · [Releases](https://github.com/0x0arash/voxkit/releases)

Voxkit works with any UI framework. The core client manages the recording session, a speech adapter handles recognition, and your UI subscribes to updates. The TinyASR adapter downloads a language model and processes audio locally. You can also [bring your own adapter](examples/README.md#custom-adapters).

## Transcribe a file

Install the TinyASR adapter and its browser runtime with npm or Bun.

```sh
npm install @voxkit/tinyasr tinyasr-web@^0.5.2
# or
bun add @voxkit/tinyasr tinyasr-web@^0.5.2
```

Add `clip.wav` to your app’s public directory and run this in a browser module.

```ts
import { transcribe } from '@voxkit/tinyasr'

const audio = new URL('/clip.wav', location.href)
const { text, srt, vtt } = await transcribe(audio, { language: 'en' })

console.log(text, srt, vtt)
```

The result includes timed words and subtitles in SRT and WebVTT formats. For another language, choose a tag from `languages` in `@voxkit/tinyasr`.

**First use** downloads a model that can be tens of megabytes. You can [preload models, show progress or host assets yourself](apps/docs/content/docs/models.mdx). For Vite development, set `optimizeDeps: { exclude: ['tinyasr-web'] }` to preserve worker and WebAssembly asset URLs.

## Dictate with a microphone

Add `@voxkit/core` to the packages above. Use HTTPS or localhost and start recording from a user gesture so the browser can request microphone access.

```html
<button id="talk" type="button">Start listening</button>
<p id="transcript" dir="auto"></p>
```

```ts
import { createVoice } from '@voxkit/core'
import { tinyasr } from '@voxkit/tinyasr'

const voice = createVoice(tinyasr({ language: 'en' }))
const button = document.querySelector<HTMLButtonElement>('#talk')!
const output = document.querySelector<HTMLElement>('#transcript')!

const unsubscribe = voice.subscribe(() => {
  const { status, text, partial, error } = voice.getSnapshot()
  output.textContent = error?.message ?? [text, partial].filter(Boolean).join(' ')
  button.disabled = status === 'starting' || status === 'stopping'
  button.textContent = status === 'listening' ? 'Stop listening' : 'Start listening'
})

button.onclick = async () => {
  try {
    if (voice.getSnapshot().status === 'listening') await voice.stop()
    else await voice.start()
  } catch (error) {
    output.textContent = error instanceof Error ? error.message : 'Recording failed'
  }
}
```

`partial` shows the words still being recognized. `text` holds the confirmed transcript. Await `voice.stop()` before saving the final words. A new session clears the transcript. When removing the UI, call `unsubscribe()` and `await voice.dispose()`.

**Using React?** Add `@voxkit/react` to a React 18+ app. Pass the client to `<VoiceProvider client={voice}>` and subscribe to just the state you need with `useVoice(s => s.text)`. [See the complete React component](apps/docs/content/docs/react.mdx).

## Choose your packages

Install only the packages you import. Each ships as a tree-shakable ES module with TypeScript declarations.

| What you want to build | Packages | Guide |
| --- | --- | --- |
| Browser speech recognition | `@voxkit/core`, `@voxkit/tinyasr` | [Models and caching](apps/docs/content/docs/models.mdx) |
| React components | `@voxkit/react` | [Hooks and providers](apps/docs/content/docs/react.mdx) |
| Dictation, typed commands or voice search | `@voxkit/input`, `@voxkit/commands`, `@voxkit/search` | [Voice interactions](apps/docs/content/docs/interactions.mdx) |
| Speech detection and live subtitles | `@voxkit/activity`, `@voxkit/webrtc`, `@voxkit/captions` | [Activity and captions](apps/docs/content/docs/captions.mdx) |
| Voice forms with field navigation and validation | `@voxkit/forms`, `@voxkit/react-hook-form` | [Forms](apps/docs/content/docs/forms.mdx) |
| Repeatable tests and session diagnostics | `@voxkit/testing`, `@voxkit/devtools` | [Testing and DevTools](apps/docs/content/docs/testing.mdx) |

## Try the playground

From a clone of this repository, run the [microphone playground](apps/playground) to try dictation, fill out a form by voice or trigger commands. Select English for the sample phrases.

```sh
bun install --frozen-lockfile
bun run build
bun run playground
```

[Contributing](CONTRIBUTING.md) · [Performance](apps/docs/content/docs/performance.mdx) · [Report an issue](https://github.com/0x0arash/voxkit/issues)

Voxkit is [MIT licensed](LICENSE). Third-party runtimes and model assets have their own licenses.
