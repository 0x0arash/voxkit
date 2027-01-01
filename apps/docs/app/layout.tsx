import { Provider } from './provider'
import './global.css'

export const metadata = {
  title: { default: 'Voxkit · Voice interactions for the web', template: '%s · Voxkit' },
  description: 'Build local speech recognition, voice commands and live captions with TypeScript and React.',
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning><body><Provider>{children}</Provider></body></html>
}
