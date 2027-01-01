# Wake words for React voice features

Use Porcupine only when the user enables hands-free activation. Keep click-to-talk available independently. Start with voice commands and expose the same activation option to search and dictation.

| Feature | Role for Porcupine | Remaining work |
| --- | --- | --- |
| Commands | Wake before a command | Transcribe, match intent, validate parameters and confirm destructive actions |
| Search | Wake before a query | Extract query, debounce previews, submit final text |
| Input | Activate focused field | Preserve selection and handle interim text |
| Forms | Start a guided session | Navigate fields, parse, validate and confirm changes |
| Captions | Optional start or stop trigger | Continuous transcription, timestamps and cue layout |
| Activity | None for general speech detection | Voice activity detection and endpointing |

## Prototype

1. Ask for microphone access on an explicit user gesture. Show a persistent listening indicator and an off switch.
2. Capture once. Feed PCM frames to the optional Web SDK worker. Keep a short rolling audio buffer in memory so speech immediately following the keyword survives startup. Preload the selected ASR model when hands-free mode is enabled.
3. On detection, replay the relevant audio and stream new frames into ASR. Suppress duplicate triggers. End on silence or timeout, then rearm. Release tracks, workers and buffers on disable or unmount.
4. Test continuous phrases, noisy rooms, false activations, missing IndexedDB, permission denial, and unsupported languages. Measure false triggers per hour, missed commands, first-word loss, idle CPU and bytes loaded.

## Integration constraints

The official React hook subscribes to WebVoiceProcessor. For shared capture prefer the lower-level Web API. The React binding requires Web Workers and IndexedDB. Custom web keywords use .ppn assets and a matching .pv model. Publicly listed languages are Mandarin, English, French, German, Italian, Japanese, Korean, Portuguese and Spanish.

The repository has an Apache 2.0 license. Picovoice also requires a valid AccessKey and monitors account limits. Never distribute a shared key. Client code cannot guarantee secrecy. Confirm the provider's supported deployment approach and commercial terms before shipping. Keep the adapter separately installed and dynamically imported.

## References

- [Repository and language list](https://github.com/Picovoice/porcupine)
- [React hook source](https://github.com/Picovoice/porcupine/blob/master/binding/react/src/use_porcupine.ts)
- [Web binding](https://github.com/Picovoice/porcupine/tree/master/binding/web)
- [React quick start](https://picovoice.ai/docs/quick-start/porcupine-react/)
- [Account requirements](https://picovoice.ai/docs/porcupine/)
- [TinyASR models](https://huggingface.co/TelegramMessenger/TinyASR)
