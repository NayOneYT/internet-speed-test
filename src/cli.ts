import { parseArgs } from 'node:util'
import { formatBytes } from './format.js'
import { measureOnce, type Sample } from './measure.js'
import { summarize, type Summary } from './stats.js'

const DEFAULT_REQUESTS = 10
const DEFAULT_TIMEOUT_SEC = 30

const USAGE = `Замер скорости скачивания.

Использование:
  npm start -- <url> [--requests ${DEFAULT_REQUESTS}] [--timeout ${DEFAULT_TIMEOUT_SEC}]

Параметры:
  <url>            адрес файла (http:// или https://)
  -n, --requests   число запросов, по умолчанию ${DEFAULT_REQUESTS}
  -t, --timeout    таймаут одного запроса в секундах, по умолчанию ${DEFAULT_TIMEOUT_SEC}
  -h, --help       показать справку`

class UsageError extends Error {}

interface Config {
  url: URL
  requests: number
  timeoutSec: number
}

function readArgs(argv: string[]) {
  try {
    return parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        requests: { type: 'string', short: 'n' },
        timeout: { type: 'string', short: 't' },
        help: { type: 'boolean', short: 'h' },
      },
    })
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error))
  }
}

function parsePositive(name: string, raw: string, integerOnly: boolean): number {
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0 || (integerOnly && !Number.isInteger(value))) {
    const kind = integerOnly ? 'целым положительным числом' : 'положительным числом'
    throw new UsageError(`${name} должен быть ${kind}, получено: ${raw}`)
  }
  return value
}

function parseUrl(raw: string | undefined): URL {
  if (raw === undefined) throw new UsageError('не указан адрес')
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new UsageError(`некорректный адрес: ${raw}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UsageError('поддерживаются только http:// и https://')
  }
  return url
}

// null означает «показать справку»
function parseConfig(argv: string[]): Config | null {
  const { values, positionals } = readArgs(argv)
  if (values.help) return null
  if (positionals.length !== 1) throw new UsageError('нужно указать ровно один адрес')

  return {
    url: parseUrl(positionals[0]),
    requests: parsePositive('--requests', values.requests ?? String(DEFAULT_REQUESTS), true),
    timeoutSec: parsePositive('--timeout', values.timeout ?? String(DEFAULT_TIMEOUT_SEC), false),
  }
}

function describeError(error: unknown, timeoutSec: number): string {
  if (error instanceof Error) {
    if (error.name === 'TimeoutError') return `таймаут (${timeoutSec} с)`
    const cause = error.cause instanceof Error ? `: ${error.cause.message}` : ''
    return `${error.message}${cause}`
  }
  return String(error)
}

function printSummary(summary: Summary, total: number): void {
  const rows: Array<[string, string]> = [
    ['Успешных запросов', `${summary.requests} из ${total}`],
    ['Среднее время запроса', `${summary.avgSeconds.toFixed(3)} с`],
    ['Всего скачано', `${formatBytes(summary.totalBytes)} (${summary.totalBytes} Б)`],
    [
      'Скорость скачивания',
      `${summary.megabytesPerSecond.toFixed(2)} МБ/с (${summary.megabitsPerSecond.toFixed(2)} Мбит/с)`,
    ],
  ]
  const width = Math.max(...rows.map(([label]) => label.length))

  console.log('Итого')
  for (const [label, value] of rows) {
    console.log(`  ${label.padEnd(width)}  ${value}`)
  }
  if (summary.requests < total) {
    console.log(`\nВнимание: ${total - summary.requests} запрос(ов) завершились ошибкой и в расчёт не вошли.`)
  }
}

async function main(): Promise<number> {
  let config: Config | null
  try {
    config = parseConfig(process.argv.slice(2))
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(`Ошибка: ${error.message}\n\n${USAGE}`)
      return 2
    }
    throw error
  }
  if (config === null) {
    console.log(USAGE)
    return 0
  }

  const { url, requests, timeoutSec } = config
  console.log(`Адрес: ${url.href}`)
  console.log(`Запросов: ${requests}, таймаут одного запроса: ${timeoutSec} с\n`)

  const samples: Sample[] = []
  // запросы идут последовательно: следующий начинается после полного завершения предыдущего
  for (let i = 1; i <= requests; i++) {
    const label = `Запрос ${i}/${requests}`
    try {
      const sample = await measureOnce(url, timeoutSec * 1000)
      samples.push(sample)
      console.log(`${label}: ${formatBytes(sample.bytes)} за ${(sample.ms / 1000).toFixed(3)} с`)
    } catch (error) {
      console.error(`${label}: ошибка: ${describeError(error, timeoutSec)}`)
    }
  }

  console.log()
  const summary = summarize(samples)
  if (summary === null) {
    console.error('Ни один запрос не завершился успешно, скорость посчитать нельзя.')
    return 1
  }
  printSummary(summary, requests)
  return 0
}

process.exitCode = await main()