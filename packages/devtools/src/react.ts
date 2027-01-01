'use client'

import { createElement, useEffect, useRef } from 'react'
import type { Voice } from '@voxkit/core'
import { createVoiceInspector, mountDevtools, type InspectorOptions, type VoiceInspector } from './index.js'

export interface VoiceDevtoolsProps extends InspectorOptions {
  client: Voice
  onInspector?(inspector: VoiceInspector | null): void
}

export function VoiceDevtools({ client, activity, limit = 80, includeText = false, now, onInspector }: VoiceDevtoolsProps) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const inspector = createVoiceInspector(client, {
      limit, includeText, ...(activity && { activity }), ...(now && { now }),
    })
    inspector.connect()
    const unmount = mountDevtools(ref.current!, inspector)
    onInspector?.(inspector)
    return () => { onInspector?.(null); unmount(); inspector.dispose() }
  }, [client, activity, limit, includeText, now, onInspector])
  return createElement('div', { ref })
}
