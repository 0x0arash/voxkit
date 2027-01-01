'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useVoiceForm } from 'voxkit/react'
import { reactHookForm } from 'voxkit/react-hook-form'

type Profile = { name: string, age: number }

export function ProfileForm() {
  const [saved, setSaved] = useState<Profile>()
  const form = useForm<Profile>({ defaultValues: { name: '' } })
  const voice = useVoiceForm(reactHookForm(form), {
    name: {
      label: 'full name',
      parse: text => text.trim(),
      validate: value => value?.trim() ? undefined : 'Enter a name.',
    },
    age: {
      parse: Number,
      validate: age => Number.isInteger(age) && age > 0 ? undefined : 'Enter a positive whole number.',
    },
  })
  return <section>
    <h2>Profile</h2>
    <p>Current field <strong>{voice.field}</strong></p>
    <label>Full name<input {...form.register('name')} /></label>
    <label>Age<input type="number" {...form.register('age', { valueAsNumber: true })} /></label>
    <div>
      <button onClick={voice.previous}>Previous</button>
      <button onClick={voice.next}>Next</button>
      <button onClick={voice.requestSubmit} disabled={voice.pending}>Review</button>
    </div>
    {voice.error && <p role="alert">{voice.error}</p>}
    {voice.confirming && <div>
      <button onClick={() => void voice.confirmSubmit(form.handleSubmit(values => setSaved(values)))}>
        Confirm profile
      </button>
      <button onClick={voice.cancel}>Cancel</button>
    </div>}
    {saved && <p role="status">Confirmed {saved.name}, age {saved.age}.</p>}
    <button onClick={() => void (voice.active ? voice.stop() : voice.start()).catch(console.error)}>
      {voice.active ? 'Stop session' : 'Start session'}
    </button>
  </section>
}
