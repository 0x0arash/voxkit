# Voice forms

A form uses the same voice client as input, search and commands. Start one interaction at a time. Each new finalized segment supplies one field value or one navigation instruction. Drafts never edit fields. This is guided dictation. It does not extract multiple fields from a sentence.

## Framework-independent controller

```ts
import { createVoiceForm, type FormAdapter } from '@voxkit/forms'
import type { Voice } from '@voxkit/core'

type Profile = { name: string, age: number }

export function profile(voice: Voice, values: Profile) {
  const adapter: FormAdapter<Profile> = {
    read: key => values[key],
    write(key, value) { values[key] = value },
  }
  return createVoiceForm(voice, adapter, {
    name: {
      label: 'full name', parse: text => text.trim(),
      validate: value => value ? undefined : 'Required',
    },
    age: {
      parse: Number,
      validate: n => Number.isInteger(n) && n > 0 ? undefined : 'Enter a positive integer',
    },
  })
}
```

Call `start()` from a user gesture or use `accept('Alex')` to feed a literal value without accessing a microphone. Subscribe with `subscribe` and read `getSnapshot()` for field, error, pending and confirming. Call `stop()` to flush recognition, then `dispose()` on teardown.

## Navigation

Field declaration order sets the sequence. Labels must be unique ignoring case. The first configured field is active initially. Use `goTo('age')`, `next()` and `previous()`. TypeScript restricts goTo to configured field paths. Next and previous return false at the boundaries. The optional adapter focus method can move keyboard focus.

The English phrases “next field”, “previous field” and “go to full name” navigate. “Submit form” requests review and “cancel submission” cancels it. Use `{ commands: false }` for literal speech or custom localization. Use `{ autoAdvance: false }` to keep the same field after a successful entry. Each entry replaces the field. For editing inside a text field use voice input instead.

## Validation and confirmation

- A field parser must return the field's declared value type. Throw a descriptive error to report parsing failures. Handle spoken numbers and locale-specific formats in the parser. Number converts numeric strings, not words.
- The field validator returns a message or undefined. It may be asynchronous and receives an AbortSignal. A new value, navigation, cancellation or disposal invalidates outstanding validation. A rejected candidate is not written.
- Host validation runs after the write. Host-invalid values remain visible for correction. Navigation waits for successful validation. Host effects already started by the adapter cannot be rolled back. Observe pending before accepting additional input.
- Call `requestSubmit()` to show a review UI. A separate explicit action calls `await confirmSubmit(callback)`. It revalidates configured fields and invokes host validation for the whole form. Speech alone never calls the submission callback. Handle submission errors in your application.

## React Hook Form

Install React and React Hook Form 7.55 or newer within major version 7. Wrap the component in VoiceProvider. See the [working profile example](../../examples/react-vite/Profile.tsx).

```tsx
import { useForm } from 'react-hook-form'
import { useVoiceForm } from '@voxkit/react'
import { reactHookForm } from '@voxkit/react-hook-form'

function useProfile() {
  const form = useForm<{ person: { age: number } }>()
  const voice = useVoiceForm(reactHookForm(form), {
    'person.age': {
      label: 'age',
      parse: Number,
      validate: n => Number.isInteger(n) && n > 0 ? undefined : 'Invalid age',
    },
  })
  return { form, voice }
}
```

Register fields using the same nested paths. The adapter sets dirty and touched state, reports voice errors, triggers host validation and focuses registered controls. The hook keeps handlers current on rerender. Changing the configured paths, labels or navigation options replaces the controller. Keep the host form identity stable for the session.

## Local demo

Run `bun run playground` and choose Voice form and English. Click Start listening, wait for the model and allow microphone access. Say “Alex”, “thirty one” and “submit form” with a pause after each phrase. Review the fields, correct them if necessary, and choose Confirm profile. Confirmation stays in memory. Stop listening when done.
