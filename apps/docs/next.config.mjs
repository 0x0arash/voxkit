import { createMDX } from 'fumadocs-mdx/next'

export default createMDX()({ output: 'export', reactStrictMode: true, experimental: { cpus: 3 } })
