/** Rules for the site's own source, checked here so nobody has to remember them. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(import.meta.dirname, '../..')

/** Every line that breaks `rule`, outside comments and `exempt` blocks, as `file: line`. */
function breaches(rule: RegExp, only: RegExp, exempt?: RegExp): string[] {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => only.test(f) && !f.includes('.test.'))
  expect(files).not.toEqual([])
  return files.flatMap((file) => {
    const code = readFileSync(join(SRC, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*/g, '')
    return (exempt ? code.replace(exempt, '') : code)
      .split('\n')
      .filter((line) => rule.test(line))
      .map((line) => `${file}: ${line.trim()}`)
  })
}

describe('motion', () => {
  it('takes every duration and curve from the tokens in :root', () => {
    // Exempt: the tokens themselves, and the block that turns motion off under reduced motion.
    const exempt = /^:root \{[\s\S]*?^\}|^@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?^\}/gm
    const literal = /(?<![\w.-])(?!0m?s)(\d*\.)?\d+m?s\b|cubic-bezier\(|steps\(|(?<![\w-])(ease|ease-in|ease-out|ease-in-out|linear)(?![\w(-])/
    expect(breaches(literal, /\.css$/, exempt)).toEqual([])
  })
})

describe('copy', () => {
  it('has no em dash', () => {
    expect(breaches(/—|&mdash;|\\u2014/, /\.tsx?$/)).toEqual([])
  })

  it('ties ﷺ to the name before it, so it never starts a line', () => {
    expect(breaches(/(?<!\u00a0|&nbsp;|\\u00a0)(ﷺ|\\ufdfa)/i, /\.tsx?$/)).toEqual([])
  })
})
