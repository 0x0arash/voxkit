export type VoiceErrorCode =
  | 'permission-denied' | 'microphone-unavailable' | 'device-disconnected'
  | 'unsupported-browser' | 'unsupported-operation' | 'model-download-failed'
  | 'timeout' | 'cancelled' | 'busy' | 'recognition-failed'

export class VoiceError extends Error {
  constructor(readonly code: VoiceErrorCode, message: string, cause?: unknown) {
    super(message, { cause })
    this.name = 'VoiceError'
  }
}

export function voiceError(reason: unknown, fallback: VoiceErrorCode = 'recognition-failed'): VoiceError {
  if (reason instanceof VoiceError) return reason
  const error = reason instanceof Error ? reason : new Error(String(reason))
  let code = fallback
  switch (error.name) {
    case 'NotAllowedError': case 'SecurityError': code = 'permission-denied'; break
    case 'NotFoundError': case 'NotReadableError': case 'OverconstrainedError': code = 'microphone-unavailable'; break
    case 'AbortError': code = 'cancelled'; break
    case 'TimeoutError': code = 'timeout'; break
  }
  return new VoiceError(code, error.message, error)
}
