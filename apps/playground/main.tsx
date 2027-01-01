import { useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import type { VoiceInspector } from '@voxkit/devtools'
import { ProfileForm } from '@example/profile'
import { exportCaptions } from '@voxkit/captions'
import { textField } from '@voxkit/input'
import { type VoiceActivity } from '@voxkit/activity'
import { languages, type Language } from '@voxkit/tinyasr'
import { VoiceProvider, useLiveCaptions, useVoice, useVoiceActivity, useVoiceClient,
  useMicrophone, usePushToTalk, useVoiceCommands, useVoiceInput, useVoiceModel } from '@voxkit/react'
import { createCapture } from './capture.js'
import './style.css'

const Tools = lazy(async () => ({ default: (await import('@voxkit/devtools/react')).VoiceDevtools }))
const modes = ['Dictation', 'Voice form', 'Commands'] as const
const names = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' })
function label(code: Language) {
  try { return names.of(code) || code } catch { return code }
}

function Meter({ activity }: { activity: VoiceActivity }) {
  const { speaking, level, status } = useVoiceActivity(activity)
  const history = useRef<number[]>([])
  const svg = useRef<SVGSVGElement>(null)
  useEffect(() => {
    if (status !== 'listening') history.current = []
    const bars = svg.current!.children
    const draw = () => {
      const values = history.current
      values.push(activity.getSnapshot().level)
      if (values.length > bars.length) values.shift()
      for (let i = 0; i < bars.length; i++) {
        const rms = values[values.length - bars.length + i] ?? 0
        const height = Math.max(3, Math.min(90, Math.sqrt(rms) * 160))
        bars[i]?.setAttribute('height', String(height))
        bars[i]?.setAttribute('y', String(48 - height / 2))
      }
    }
    draw()
    if (status !== 'listening') return
    const id = setInterval(draw, 80)
    return () => clearInterval(id)
  }, [activity, status])
  return <>
    <svg className="meter" ref={svg} viewBox="0 0 360 96" aria-hidden="true">
      {Array.from({ length: 60 }, (_, i) => <rect key={i} x={6*i} width="3.5" rx="2" />)}
    </svg>
    <div className="meter-label"><span>{status === 'error' ? 'Meter unavailable' : speaking ? 'Speech' : 'Input level'}</span>
      <span>{level ? Math.round(20*Math.log10(level)) : '−∞'} dBFS</span></div>
  </>
}

type Control = { active: boolean, start(): Promise<void>, stop(): Promise<void> }

function TalkButtons({ control, reset }: { control: Control; reset(): void }) {
  const client = useVoiceClient()
  const status = useVoice(state => state.status)
  const { bind } = usePushToTalk(control)
  const starting = status === 'starting'
  const recording = status === 'listening' || status === 'paused'
  return <>
    <button className="record" type="button" disabled={status === 'stopping'} onClick={() => {
      reset()
      void (starting ? client.cancel() : control.active ? control.stop() : control.start()).catch(console.error)
    }}>
      <span className={starting || recording ? 'square' : 'circle'} />
      {status === 'stopping' ? 'Stopping…' : starting ? 'Cancel' : recording ? 'Stop listening' : 'Start listening'}
    </button>
    <div className="talk">
      <button type="button" className="hold" disabled={status === 'stopping'} {...bind}>Hold to talk</button>
      {recording && <button type="button" onClick={() => {
        void (status === 'paused' ? client.resume() : client.pause()).catch(console.error)
      }}>{status === 'paused' ? 'Resume listening' : 'Pause listening'}</button>}
    </div>
  </>
}

function Workspace({ activity, language, change, settings }: {
  settings: ReturnType<typeof createCapture>["settings"]
  activity: VoiceActivity, language: Language, change: (value: Language) => void
}) {
  const client = useVoiceClient()
  const { status, error } = useVoice()
  const model = useVoiceModel()
  const mic = useMicrophone()
  const [mode, setMode] = useState<typeof modes[number]>('Dictation')
  const [notes, setNotes] = useState('')
  const [color, setColor] = useState('Mint')
  const [match, setMatch] = useState<string>()
  const [inspector, setInspector] = useState<VoiceInspector | null>(null)
  const [tools, setTools] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const input = useVoiceInput({ ...textField(() => field.current, setNotes), mode: 'append' })
  const actions = {
    'paint it blue': () => setColor('Blue'),
    'paint it pink': () => setColor('Pink'),
    'paint it mint': () => setColor('Mint'),
  }
  const commands = useVoiceCommands(actions, key => {
    setMatch(key ?? 'No match')
    inspector?.command(key)
  })
  const { cues, text, partial } = useLiveCaptions()
  const busy = !['idle','error'].includes(status)
  const downloading = model.status === 'downloading'
  const message = status === 'starting' ? downloading ? 'Loading model' : 'Opening microphone' : status
  function controls(control: Control) {
    return <section className="capture">
      <div className="row"><strong>Microphone</strong><span className={'state ' + status}>{message}</span></div>
      <label>Recognition language
        <select disabled={busy} value={language} onChange={e => change(e.target.value as Language)}>
          {languages.map(l => <option value={l} key={l}>{label(l)} · {l}</option>)}
        </select>
      </label>
      <label>Input device
        <select value={mic.selected} disabled={status === 'starting' || status === 'stopping'}
          onChange={event => void mic.select(event.target.value).catch(console.error)}>
          <option value="">System default</option>
          {mic.devices.filter(device => device.deviceId && device.deviceId !== 'default').map((device, i) =>
            <option key={device.deviceId} value={device.deviceId}>{device.label || 'Microphone ' + (i + 1)}</option>)}
        </select>
      </label>
      <details key={language} className="limits">
        <summary>Session settings</summary>
        <p>Microphone permission · {mic.permission}</p>
        <label>Listening mode
          <select disabled={busy} defaultValue="continuous" onChange={event => {
            settings.continuous = event.target.value === 'continuous'
          }}>
            <option value="continuous">Continuous</option>
            <option value="once">One utterance</option>
          </select>
        </label>
        <label>Stop after silence
          <select disabled={busy} defaultValue="0" onChange={event => {
            settings.autoStopAfterSilence = Number(event.target.value)
          }}>
            <option value="0">Off</option>
            {[2, 5, 10].map(n => <option key={n} value={n * 1000}>{n} seconds</option>)}
          </select>
        </label>
        <label>Maximum duration
          <select disabled={busy} defaultValue="0" onChange={event => {
            settings.maxDuration = Number(event.target.value)
          }}>
            <option value="0">No limit</option>
            {[1, 5, 15].map(n => <option key={n} value={n * 60000}>{n} min</option>)}
          </select>
        </label>
      </details>
      <Meter activity={activity} />
      <TalkButtons control={control} reset={() => setMatch(undefined)} />
      {downloading ? <div className="progress"><progress value={model.progress} max={1} /> {Math.round(model.progress*100)}%</div> :
        <p>{model.status === 'cached' ? 'Model ready on this device.' : 'First use downloads a language model (about 30–38 MiB). Allow microphone access when prompted.'}</p>}
      {mic.error && !error && <p role="alert">{mic.error.message}</p>}
      {error && <p role="alert">{error.code === 'permission-denied' ? 'Allow microphone access in your browser settings, then retry.' : error.message}</p>}
    </section>
  }
  return <>
    <nav aria-label="Interaction">{modes.map(name =>
      <button key={name} disabled={busy} aria-pressed={mode === name} onClick={() => setMode(name)}>{name}</button>)}</nav>
    <div className="workspace">
      {mode === 'Voice form' ? <ProfileForm controls={controls} /> : <>
        {controls(mode === 'Dictation' ? input : commands)}
        {mode === 'Dictation' ? <section className="notes">
          <div className="row"><h2>Voice notes</h2><button disabled={!notes || busy} onClick={() => setNotes('')}>Clear</button></div>
          <textarea ref={field} dir="auto" aria-label="Voice notes" placeholder="Speak to add a note, or type here…" value={notes} onChange={e => setNotes(e.target.value)} />
          <div className="row"><small>{notes.length} characters</small><button disabled={!notes} onClick={() => void navigator.clipboard.writeText(notes)}>Copy text</button></div>
        </section> : <section>
          <h2>Color commands</h2><p>Choose English and say one of these phrases.</p>
          <div className={'swatch ' + color}>{color}</div>
          {Object.keys(actions).map(key => <span className="phrase" key={key}>“{key}”</span>)}
          <p role="status">{match}</p>
        </section>}
      </>}
    </div>
    <section className="transcript">
      <div className="row"><h2>Live captions</h2><div>{(['vtt','srt'] as const).map(format =>
        <button key={format} disabled={!cues.length} onClick={() => {
          const a = document.createElement('a')
          a.href = URL.createObjectURL(new Blob([exportCaptions(cues, format)], { type: 'text/plain' }))
          a.download = 'voxkit.' + format
          a.click()
          setTimeout(() => URL.revokeObjectURL(a.href), 1000)
        }}>↓ {format.toUpperCase()}</button>)}</div></div>
      <p dir="auto" aria-live="polite">{text || (!partial && 'Your transcript will appear here.')} <em>{partial}</em></p>
    </section>
    <button className="toggle" aria-expanded={tools} onClick={() => setTools(!tools)}>{tools ? 'Hide' : 'Show'} DevTools</button>
    {tools && <Suspense fallback="Opening DevTools…"><Tools onInspector={setInspector} client={client} activity={activity} /></Suspense>}
  </>
}

function Playground() {
  const [language, setLanguage] = useState<Language>('en')
  const { client, activity, microphone, settings } = useMemo(() => createCapture(language), [language])
  return <main>
    <header>
      <div><b>◖ıı◗</b> voxkit <small>v1.1</small></div>
      <span>On-device recognition</span>
      <a href="https://voxkit-docs.pages.dev/docs" target="_blank" rel="noopener noreferrer">Docs ↗</a>
    </header>
    <h1>Speech playground</h1>
    <p>Try TinyASR in your browser. Audio stays on this device.</p>
    <VoiceProvider client={client} microphone={microphone}><Workspace settings={settings} activity={activity} language={language} change={setLanguage} /></VoiceProvider>
  </main>
}
createRoot(document.getElementById('root')!).render(<Playground />)
