import { DocsLayout } from 'fumadocs-ui/layouts/docs'
import { AudioLines } from 'lucide-react'
import { source } from '@/lib/source'

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DocsLayout tree={source.getPageTree()} nav={{ title: <><AudioLines /> Voxkit</>, url: '/' }}
    links={[{ text: 'Playground', url: 'https://voxkit-playground.pages.dev', external: true }]}
    githubUrl="https://github.com/0x0arash/voxkit">{children}</DocsLayout>
}
