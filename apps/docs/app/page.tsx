import Link from 'next/link'
import { ArrowRight, AudioLines, Braces, Captions, Mic, Terminal } from 'lucide-react'
import { Install } from './install'

const links = [
  { icon: Mic, name: 'Voice input', text: 'Dictate into a field and preserve the cursor.', href: '/docs/interactions' },
  { icon: Captions, name: 'Live captions', text: 'Follow timed words and export subtitles.', href: '/docs/captions' },
  { icon: Braces, name: 'Typed forms', text: 'Parse spoken values and validate each field.', href: '/docs/forms' },
  { icon: Terminal, name: 'Testing', text: 'Replay speech events without a microphone.', href: '/docs/testing' },
]
export default function Home() {
  return <div className="vk"><main>
    <header><Link className="logo" href="/"><AudioLines size={34}/>Voxkit</Link>
      <nav><Link href="/docs">Docs</Link><Link href="/docs/reference">API</Link>
      <a href="https://voxkit-playground.pages.dev">Playground ↗</a>
      <a href="https://github.com/0x0arash/voxkit">GitHub ↗</a></nav>
    </header>
    <div className="hero">
      <section>
        <div className="eyebrow">V1.0 &nbsp; / &nbsp; TypeScript + React</div>
        <h1>Give your app<br/><i>a voice input.</i></h1>
        <p>Turn speech into text, commands and captions in the browser. Keep audio on the device with TinyASR.</p>
        <div className="actions"><Link href="/docs">Get started <ArrowRight size={17}/></Link><Install /></div>
      </section>
      <figure aria-label="Example of speech turned into a typed search command">
        <figcaption><span>Speech to command</span><span>01 / EN</span></figcaption>
        <svg viewBox="0 0 420 130" aria-hidden="true">{Array.from({ length: 84 }, (_, i) => {
          const env = [10, 31, 48, 67].reduce((a,b) => a + Math.exp(-(((i-b)/6)**2)), 0)
          const h = 3 + env * (35 + 79 * Math.sin(i*4.3)**2)
          return <rect key={i} x={i*5} y={65-h/2} width={3} height={h} rx="1.5" fill={i>38?'#dcfa9c':'#5fd5b6'}/>
        })}</svg>
        <div className="phrase">Search for <mark>green tea</mark></div>
        <pre><code><em>createVoiceCommands</em>(voice, {'{'}{'\n'}  <b>'search for :query*'</b>: ({'{ query }'}) =&gt;{'\n'}    search(query),{'\n'}{'}'})</code></pre>
      </figure>
    </div>
    <div className="features">{links.map(({ icon: Icon, name, href, text }) =>
      <Link key={name} href={href}><Icon size={24}/><h2>{name} <ArrowRight size={16}/></h2><p>{text}</p></Link>)}</div>
  </main></div>
}
