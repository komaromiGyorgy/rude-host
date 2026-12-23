import { pages } from '../pages/index.ts'
import type { PageResult, Problem, Report, RudePage } from '../types.ts'

const SHOWN = 3

type Paint = (code: number, line: string) => string
const painter = (colour: boolean): Paint => (code, line) => colour ? `\u001b[${code}m${line}\u001b[0m` : line

export function headline(report: Report): string {
  const total = report.results.length
  const broken = report.results.filter((result) => !result.ok).length
  const of = `${total} ${total === 1 ? 'page' : 'pages'}`
  if (broken) return `${report.embed} breaks on ${broken} of ${of}`
  return `${report.embed} is fine on ${total === 1 ? '1 page' : `all ${of}`}`
}

export function line(problem: Problem): string {
  const moment = problem.moment === 'start' ? '' : problem.moment
  if (problem.kind === 'check') return `${moment ? `${moment} ` : ''}check: ${problem.message}`
  return `${moment ? `${moment}: ` : ''}${problem.message}`
}

/** The first three, and the check's own finding even when it comes later. */
export function chosen(problems: Problem[]): Problem[] {
  const first = problems.slice(0, SHOWN)
  const check = problems.find((problem) => problem.kind === 'check')
  if (check && !first.includes(check)) first[SHOWN - 1] = check
  return first
}

export const sentence = (does: string) => does[0]!.toLowerCase() + does.slice(1)

/** What the comparison left out, and why. */
export const unsteady = ({ unsteady: names }: Report): string => (
  `Not compared, because two normal pages already differ there: ${names.slice(0, 6).join(', ')}${names.length > 6 ? ` and ${names.length - 6} more` : ''}.`
)

/** The pages as a text for a prompt: what each does, and how to survive it. */
export function rules(): string {
  return [
    `This script gets pasted into websites that we do not control. It has to survive these ${pages.length} pages:`,
    '',
    ...pages.map((page, i) => `${i + 1}. A page that ${sentence(page.does)} ${page.survive}`),
    '',
  ].join('\n')
}

function broken({ page, problems }: PageResult, paint: Paint): string[] {
  const shown = chosen(problems)
  const rest = problems.length - shown.length
  return [
    paint(1, `${page.title} (${page.id})`),
    ...shown.map((problem) => paint(31, `  ${line(problem)}`)),
    ...rest ? [`  and ${rest} more`] : [],
    `  This page: ${sentence(page.does)}`,
    `  To survive it: ${page.survive}`,
    '',
  ]
}

export function text(report: Report, colour = false): string {
  const paint = painter(colour)
  const fine = report.results.filter((result) => result.ok).map((result) => result.page.title)
  const lines = [paint(1, `${headline(report)}.`), '']
  for (const result of report.results) if (!result.ok) lines.push(...broken(result, paint))
  if (report.manners.length) {
    lines.push('It also changes the page around it:', ...report.manners.map((manner) => `  ${manner}`), '')
  }
  if (report.unsteady.length) lines.push(unsteady(report), '')
  if (fine.length) lines.push(`Fine on: ${fine.join(', ')}.`, '')
  return lines.join('\n').replace(/\n+$/, '\n')
}

export function list(colour = false): string {
  const paint = painter(colour)
  const one = (page: RudePage) => [
    paint(1, `${page.id}  ${page.title}`),
    `  ${page.does}`,
    ...page.links.length ? page.links.map((link) => `  Seen in: ${link.text}, ${link.url}`) : ['  No public example found.'],
  ].join('\n')
  return `${pages.map(one).join('\n\n')}\n`
}
