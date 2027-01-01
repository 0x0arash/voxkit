# @voxkit/microphone

Share browser audio capture and switch input devices without replacing the stream used by a recognizer.

```sh
npm install @voxkit/microphone @voxkit/core @voxkit/tinyasr tinyasr-web@^0.5.2
```

```ts
import { createMicrophone, withMicrophone } from '@voxkit/microphone'
import { createVoice } from '@voxkit/core'
import { tinyasr } from '@voxkit/tinyasr'

const mic = createMicrophone({ echoCancellation: true, noiseSuppression: true })
const voice = createVoice(withMicrophone(mic, tinyasr({ language: 'en' })))
```

Call `voice.start()` from a user gesture. Subscribe to `mic` for device and permission updates. Stop the client before disposing the microphone. Each direct consumer of `mic.acquire()` must release its lease.

[Guide](https://voxkit-docs.pages.dev/docs/sessions) · [Playground](https://voxkit-playground.pages.dev) · [API](https://voxkit-docs.pages.dev/docs/reference#voxkitmicrophone)
