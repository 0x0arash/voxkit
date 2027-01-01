# voxkit

Headless speech recognition, dictation, commands, captions and voice forms for TypeScript and React.

```sh
npm install voxkit tinyasr-web@^0.5.2
```

```ts
import { createVoice } from 'voxkit'
import { tinyasr } from 'voxkit/tinyasr'

const client = createVoice(tinyasr({ language: 'en' }))
// Start on a user gesture and await client.stop() to flush final words.
```

[Documentation and examples](https://github.com/0x0arash/voxkit#readme) · [API reference](https://github.com/0x0arash/voxkit/blob/main/apps/docs/content/docs/reference.mdx) · [Report an issue](https://github.com/0x0arash/voxkit/issues)

ES modules with TypeScript declarations. MIT license. Third-party runtimes and model assets have their own terms.
