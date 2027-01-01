# Voxkit competitive research

## Recommendation

Build a headless React toolkit for adding local speech to existing controls. Make the central promise testable. The app knows whether to type what someone said, search for it, or act on it. Developers should be able to reproduce that decision without speaking into a microphone.

[The npm registry](https://registry.npmjs.org/voxkit) returned 404 during this review. That is a snapshot, not a reservation. A [Rust voice pipeline toolkit](https://docs.rs/voxkit/latest/voxkit/) already uses Voxkit. Use “Voxkit for React” in search titles if keeping the name. Check brand conflicts before investing in a launch.

## What developers can already get

Versions are npm latest tags observed during this review. Findings describe documented features, not hands-on performance tests. The last column proposes product work and does not claim competitors lack every feature listed.

| Project | Documented strengths | Where Voxkit could add value |
| --- | --- | --- |
| [tinyasr-react 0.4.0](https://www.npmjs.com/package/tinyasr-react) | Local file and mic transcription, interim text, verified model caching, React hook | Bind transcripts to selections, focus, validation and undo |
| [tinyasr-web 0.5.2](https://www.npmjs.com/package/tinyasr-web) | Live streams, files, player captions, Web Speech compatibility | Reuse as a candidate engine. Expose headless cues and synchronized React state |
| [react-speech-recognition 4.0.1](https://github.com/JamesBrill/react-speech-recognition) | Global mic, polyfills, fuzzy matching, wildcard parameters | Resolve conflicts between commands and dictation, explain matching decisions |
| [VoiceInput](https://voiceinput.dev/) | Drop-in textarea and hook with swappable OpenAI, ElevenLabs and Deepgram providers | Deliver comparable field integration with no token endpoint and local audio processing |
| [use-voice-search 1.0.1](https://www.npmjs.com/package/use-voice-search) | Web Speech API hook for React | Separate draft previews from committed queries, prevent stale responses and duplicate submissions |
| [voice-form-agent 0.1.5](https://www.npmjs.com/package/voice-form-agent) | Vapi-powered conversational forms | Offer predictable per-field capture with local parsing, review and correction |
| [@speechly/react-voice-forms 1.3.6](https://www.npmjs.com/package/@speechly/react-voice-forms) | React voice form components | Integrate with existing controls and validation. Treat this as prior art, service availability unverified |
| [@ricky0123/vad-react 0.0.37](https://github.com/ricky0123/vad) | Speech boundaries and audio segments | Let apps consume activity without loading transcription weights. Share the mic when both are active |
| [use-voice-control 0.1.325](https://www.npmjs.com/package/use-voice-control) | React speech recognition, synthesis, activity detection and interruption | Focus on interactions inside existing apps, with explicit routing and replayable tests |

## Closest substitute

A developer can already combine tinyasr-web's SpeechRecognition implementation with react-speech-recognition's polyfill support, plus a VAD hook. This is a plausible integration to test, not a verified drop-in pairing. Benchmark against this combination before claiming savings. Offline operation, a shared microphone, wildcard matching, and captions are weak differentiators on their own.

## First demo and acceptance tests

Build one page with a notes editor, a search field and a command palette. Let a developer replay the same recorded transcript events through all three.

| Scenario | Expected behavior |
| --- | --- |
| Dictate “open settings” in notes | Insert literal text at the selection. No navigation |
| Say the same phrase in command mode | Show the match on interim text. Navigate once on final text |
| Switch focus halfway through an utterance | Never insert a late result into the newly focused field. Cancel the pending edit or offer recovery |
| Say “blue” then “blue shoes” in search | Preview changing text, discard stale responses and commit once |
| Two scopes match a command | Prefer the explicitly active scope. Ask on unresolved ties |
| Permission denied or model unavailable | Keep keyboard input working and offer a clear retry |
| Unmount during capture | Release owned tracks after the last subscriber leaves. Preserve caller-owned streams |

Design a pure TypeScript event reducer with stable utterance IDs. Keep draft text separate from committed edits. Provide a test adapter for partial, final, cancel and error events. Make routing diagnostics opt-in and avoid persisting audio or transcripts by default.

## Release sequence

1. Ship voice input, commands and search over one local session. Include basic speech activity events where the engine supports them. Validate React Strict Mode, SSR imports, IME composition, RTL selection and undo.
2. Add independent VAD and captions. Measure the cost of a second detector before enabling one alongside the recognizer. Expose timed words, cue segmentation and subtitle export.
3. Add form adapters. Begin with focused fields, schema validation and explicit submit confirmation. Implement locale-specific parsers separately from transcription. [TinyASR language coverage](https://huggingface.co/TelegramMessenger/TinyASR) does not establish natural-language form extraction accuracy.

## Evidence to publish

Measure cold and warm time to first partial, speech-end to final latency, peak memory, active tracks and workers, and duplicate actions per replay. Report initial compressed JS, deferred runtime, WASM and model bytes separately. Compare one hook with three concurrent hooks on the same audio. Test Chromium, Firefox and Safari on named hardware. Verify offline reload and inspect network requests for audio egress. Publish actual results before advertising size or speed advantages.
