'use client'

import { useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { useVoiceForm } from '@voxkit/react'
import { reactHookForm } from '@voxkit/react-hook-form'

type Profile = { name: string, age: number }

function parseAge(text: string) {
  const parts = text.toLowerCase().replace(/[.!?]+$/, '').split(/[ -]+/)
  const small = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
  const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
  const first = parts[0] ?? ''
  if (parts.length === 1 && /^\d+$/.test(first)) return Number(first)
  if (parts.length === 1 && small.includes(first)) return small.indexOf(first)
  const unit = parts.length === 1 ? 0 : small.indexOf(parts[1] ?? '')
  if (parts.length <= 2 && tens.includes(first) && unit >= 0 && unit < 10)
    return (tens.indexOf(first) + 2) * 10 + unit
  return NaN
}

type Control = { active: boolean, start(): Promise<void>, stop(): Promise<void> }

export function ProfileForm({ controls }: { controls?: (voice: Control) => ReactNode }) {
  const [saved, setSaved] = useState<Profile>()
  const form = useForm<Profile>({ defaultValues: { name: '' } })
  const voice = useVoiceForm(reactHookForm(form), {
    name: {
      label: 'full name',
      parse: text => text.trim().replace(/[.!?]+$/, ''),
      validate: value => value?.trim() ? undefined : 'Enter a name.',
    },
    age: {
      parse: parseAge,
      validate: age => Number.isInteger(age) && age > 0 ? undefined : 'Enter a positive whole number.',
    },
  })
  return <>
    {controls?.(voice)}
    <section className="profile">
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
    {!controls && <button onClick={() => void (voice.active ? voice.stop() : voice.start()).catch(console.error)}>
      {voice.active ? 'Stop session' : 'Start session'}
    </button>}
  </section></>
}
