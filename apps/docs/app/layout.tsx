import { RootProvider } from 'fumadocs-ui/provider/next'
import './global.css'

export const metadata = {
  title: { default: 'Voxkit · Voice interactions for the web', template: '%s · Voxkit' },
  description: 'Build local speech recognition, voice commands and live captions with TypeScript and React.',
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning><body><RootProvider>{children}</RootProvider></body></html>
}
