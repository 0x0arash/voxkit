import type { Voice } from '@voxkit/core'
import { interaction, type Interaction } from '@voxkit/core/interaction'

type Key<S extends string> = S extends `:${infer K}*` ? K : S extends `:${infer K}` ? K : never
type Keys<S extends string> = S extends `${infer Head} ${infer Tail}` ? Key<Head> | Keys<Tail> : Key<S>
export type CommandParams<S extends string> = { [K in Keys<S>]: string }
export type Commands<P extends string> = { [K in P]: (params: CommandParams<K>) => void }

function compile(pattern: string) {
  const tokens = pattern.trim().split(/ +/)
  const names = new Set<string>()
  let weight = 0
  const parts = tokens.map((token, i) => {
    if (!token.startsWith(':')) {
      if (!token || /\s/.test(token)) throw new Error('Use space-separated command words')
      weight += 2
      return { literal: token.toLowerCase() }
    }
    const rest = token.endsWith('*')
    const name = token.slice(1, rest ? -1 : undefined)
    if (!name || /[\s:*]/.test(name) || names.has(name) || (rest && i !== tokens.length - 1))
      throw new Error('Invalid parameter in ' + pattern)
    names.add(name)
    if (!rest) weight++
    return { name, rest }
  })
  return {
    weight,
    match(words: string[]) {
      if (words.length < parts.length || (words.length > parts.length && !parts.at(-1)?.rest)) return
      const params: Record<string, string> = Object.create(null)
      for (const [i, part] of parts.entries()) {
        const word = words[i]!
        if (part.name !== undefined) params[part.name] = part.rest ? words.slice(i).join(' ') : word
        else if (word.toLowerCase() !== part.literal) return
      }
      return params
    },
  }
}

/** Compile once and invoke at most one handler per utterance. */
export function createCommandMatcher<const P extends string>(commands: Commands<P>) {
  const entries = (Object.keys(commands) as P[]).map(key => ({ key, ...compile(key) }))
    .sort((a, b) => b.weight - a.weight)
  return (phrase: string): P | undefined => {
    const input = phrase.trim().replace(/[.!?。！？؟]+$/u, '')
    if (!input) return
    const words = input.split(/\s+/)
    for (const { key, match } of entries) {
      const params = match(words)
      if (params) {
        commands[key](params as CommandParams<P>)
        return key
      }
    }
  }
}

export function createVoiceCommands<const P extends string>(client: Voice, commands: Commands<P>, onMatch?: (pattern: P | undefined) => void): Interaction {
  const match = createCommandMatcher(commands)
  return interaction(client, () => ({
    update(_, delta) { if (delta) { const pattern = match(delta); onMatch?.(pattern) } },
  }))
}
