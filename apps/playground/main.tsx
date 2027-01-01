import * as React from 'react'
import { createRoot } from 'react-dom/client'
import { createVoice } from 'voxkit'
import { VoiceProvider, useVoice } from 'voxkit/react'
import { ProfileForm } from '@example/profile'
import './style.css'

let speak: ((text: string) => void) | undefined
const client = createVoice({
  async cached() { return true },
  async download() {},
  async open(events) {
    let text = ''
    return {
      async start() {
        speak = phrase => {
          text += (text ? ' ' : '') + phrase
          events.final(text)
        }
      },
      async stop() { speak = undefined },
    }
  },
})

function Playground() {
  const status = useVoice(s => s.status)
  const [text, setText] = React.useState('')
  return <main>
    <header>VOXKIT / 0.4 <span>{status}</span></header>
    <h1>Voice form playground</h1>
    <p>Start a session, then send one phrase at a time. Try “Alex”, “31” and “submit form”. This simulation runs locally without a microphone.</p>
    <ProfileForm />
    <form onSubmit={e => {
      e.preventDefault()
      if (text.trim()) speak?.(text.trim())
      setText('')
    }}>
      <label>Simulated speech<input value={text} onChange={e => setText(e.target.value)} /></label>
      <button disabled={status !== 'listening' || !text.trim()}>Send phrase</button>
    </form>
  </main>
}
createRoot(document.getElementById('root')!).render(<VoiceProvider client={client}><Playground /></VoiceProvider>)
