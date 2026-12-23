#!/usr/bin/env node
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { html } from './report/html.ts'
import { list, rules, text } from './report/text.ts'
import { run } from './run.ts'
import type { Report } from './types.ts'

const USAGE = `Usage: rude-host <embed> [--check file] [--only id,id] [--html file] [--json]
       rude-host --rules
       rude-host --list

  <embed>        a .js file, a URL, or a .html file holding the snippet customers paste
  --check file   a module that uses the embed like a visitor would
  --only id,id   only these pages
  --html file    also write the report as one HTML file
  --json         print the report as JSON, without screenshots
  --rules        print how to survive the pages, as a text for a prompt
  --list         print the pages and where they were seen

Exit code: 0 fine everywhere, 1 something broke, 2 wrong usage or broken on a normal page.
`

function json(report: Report): string {
  const results = report.results.map(({ page, ok, problems }) => {
    const { id, title, does, survive, links } = page
    return { page: { id, title, does, survive, links }, ok, problems }
  })
  return `${JSON.stringify({ ...report, results }, null, 2)}\n`
}

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      check: { type: 'string' },
      only: { type: 'string' },
      html: { type: 'string' },
      json: { type: 'boolean' },
      rules: { type: 'boolean' },
      list: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  const colour = !!process.stdout.isTTY && !process.env['NO_COLOR']
  if (values.help) {
    process.stdout.write(USAGE)
    return 0
  }
  if (values.rules) {
    process.stdout.write(rules())
    return 0
  }
  if (values.list) {
    process.stdout.write(list(colour))
    return 0
  }
  if (positionals.length !== 1) {
    process.stderr.write(USAGE)
    return 2
  }

  const only = values.only?.split(',').map((id) => id.trim()).filter(Boolean)
  const report = await run(positionals[0]!, { check: values.check, only })
  if (values.html) writeFileSync(values.html, html(report))
  if (values.json) {
    process.stdout.write(json(report))
  } else {
    process.stdout.write(text(report, colour))
    if (!values.check) process.stdout.write('\nNo --check file, so nothing was clicked or typed.\n')
    if (values.html) process.stdout.write(`\nHTML report: ${values.html}\n`)
  }
  return report.results.every((result) => result.ok) ? 0 : 1
}

const code = await main().catch((error: Error) => {
  process.stderr.write(`rude-host: ${error.message}\n`)
  return 2
})
// A check file may leave a timer or a server behind.
process.stdout.write('', () => process.exit(code))
