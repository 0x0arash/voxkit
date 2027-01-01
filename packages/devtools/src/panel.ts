import type { VoiceInspector } from './index.js'

/** Mount an isolated view of a caller-owned, connected inspector. */
export function mountDevtools(host: HTMLElement, inspector: VoiceInspector) {
  const doc = host.ownerDocument
  const container = doc.createElement('div')
  host.append(container)
  const root = container.attachShadow({ mode: 'open' })
  const style = doc.createElement('style')
  style.textContent = `
    section{background:#162320;color:#e8f8ef;border-radius:16px;padding:18px;font:13px/1.55 system-ui}
    header,nav,article{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
    header{justify-content:space-between;margin-bottom:14px}
    strong{font-size:15px}button,select{font:inherit;color:inherit;border:1px solid #48635b;background:#223831;padding:5px 10px;border-radius:7px;cursor:pointer}
    article{color:#a1edcd;font:12px/1.7 monospace;margin:8px 0}
    ol{margin:12px 0 0;padding:0;max-height:235px;overflow:auto;list-style:none}
    li{display:grid;grid-template-columns:70px 65px 1fr;border-top:1px solid #32443e;padding:6px 0;overflow-wrap:anywhere}
    time{color:#a0b3ab;font:11px/20px monospace}b{color:#9de7c6;font-size:12px}
  `
  const section = doc.createElement('section')
  section.setAttribute('aria-label', 'Voxkit DevTools')
  root.append(style, section)
  const header = doc.createElement('header')
  const title = doc.createElement('strong')
  title.textContent = 'Voxkit DevTools'
  const nav = doc.createElement('nav')
  const filter = doc.createElement('select')
  filter.setAttribute('aria-label', 'Filter events')
  for (const kind of ['All events','session','model','activity','partial','final','command','error']) {
    const option = doc.createElement('option')
    option.textContent = kind
    filter.append(option)
  }
  const pause = doc.createElement('button')
  const clear = doc.createElement('button')
  clear.textContent = 'Clear'
  clear.onclick = inspector.clear
  pause.onclick = () => inspector.getSnapshot().paused ? inspector.resume() : inspector.pause()
  nav.append(filter, pause, clear)
  header.append(title, nav)
  const status = doc.createElement('article')
  const list = doc.createElement('ol')
  section.append(header, status, list)
  const ms = (n: number | null) => n === null ? '—' : Math.round(n) + 'ms'
  let previous: unknown
  function render() {
    const s = inspector.getSnapshot()
    pause.textContent = s.paused ? 'Resume' : 'Pause'
    status.textContent = [
      s.status, 'model ' + s.model + ' ' + Math.round(s.progress * 100) + '%',
      'start ' + ms(s.startupMs), 'draft ' + ms(s.firstPartialMs), 'final ' + ms(s.firstFinalMs),
      ...(s.activity ? [s.activity + ' / ' + (s.speaking ? 'speech' : 'quiet') + ' / ' + Math.round(s.level * 100) + '%'] : []),
    ].join(' · ')
    if (previous === s.events) return
    previous = s.events
    const rows = doc.createDocumentFragment()
    for (let i = s.events.length - 1; i >= 0; i--) {
      const event = s.events[i]!
      if (filter.selectedIndex > 0 && filter.value !== event.kind) continue
      const row = doc.createElement('li')
      const time = doc.createElement('time')
      const kind = doc.createElement('b')
      time.textContent = ms(event.at)
      kind.textContent = event.kind
      row.append(time, kind, doc.createTextNode(event.detail))
      rows.append(row)
    }
    if (!rows.childNodes.length) rows.append('No events yet')
    list.replaceChildren(rows)
  }
  filter.onchange = () => { previous = undefined; render() }
  const unsubscribe = inspector.subscribe(render)
  render()
  return () => { unsubscribe(); container.remove() }
}
