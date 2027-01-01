import { createMDX } from 'fumadocs-mdx/next'

export default createMDX()({ reactStrictMode: true, experimental: { cpus: 3 } })
