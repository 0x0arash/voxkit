'use client'

import { RootProvider } from 'fumadocs-ui/provider/next'
import { lazy } from 'react'

const SearchDialog = lazy(() => import('./search'))

export function Provider({ children }: { children: React.ReactNode }) {
  return <RootProvider search={{ SearchDialog }}>{children}</RootProvider>
}
