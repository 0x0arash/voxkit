'use client'
import { Copy, Check } from 'lucide-react'
import { useState } from 'react'

export function Install() {
  const [copied, setCopied] = useState(false)
  const cmd = 'bun add @voxkit/core @voxkit/tinyasr tinyasr-web'
  return <button aria-label="Copy install command" onClick={async () => {
    try {
      await navigator.clipboard.writeText(cmd)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch { window.prompt('Copy this command', cmd) }
  }}>{copied ? 'Copied' : cmd}{copied ? <Check size={15}/> : <Copy size={15}/>}</button>
}
