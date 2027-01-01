'use client'

import { createElement, useEffect, useRef } from 'react'
import type { Voice } from '@voxkit/core'
import { createVoiceInspector, mountDevtools, type InspectorOptions } from './index.js'

export function VoiceDevtools({ client, activity, limit = 80, includeText = false, now }: InspectorOptions & { client: Voice }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const inspector = createVoiceInspector(client, {
      limit, includeText, ...(activity && { activity }), ...(now && { now }),
    })
    inspector.connect()
    const unmount = mountDevtools(ref.current!, inspector)
    return () => { unmount(); inspector.dispose() }
  }, [client, activity, limit, includeText, now])
  return createElement('div', { ref })
}
