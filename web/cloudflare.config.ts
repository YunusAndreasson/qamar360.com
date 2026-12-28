import type { CloudflareConfig } from 'cf/config'

export default {
  worker: {
    name: 'qamar360',
    compatibilityDate: '2026-08-30',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: './src/server.ts',
    observability: { enabled: true },
    domains: ['qamar360.com', 'www.qamar360.com'],
  },
} satisfies CloudflareConfig
