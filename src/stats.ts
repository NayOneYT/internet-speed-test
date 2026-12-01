import type { Sample } from './measure.js'

export interface Summary {
  requests: number
  totalBytes: number
  avgSeconds: number // среднее время одного запроса
  megabytesPerSecond: number // МБ/с, 1 МБ = 1 000 000 байт
  megabitsPerSecond: number // Мбит/с, 1 Мбит = 1 000 000 бит
}

const MEGA = 1_000_000
const BITS_IN_BYTE = 8

export function summarize(samples: readonly Sample[]): Summary | null {
  if (samples.length === 0) return null

  const totalBytes = samples.reduce((sum, s) => sum + s.bytes, 0)
  const totalSeconds = samples.reduce((sum, s) => sum + s.ms, 0) / 1000

  // скорость = сумма байт / сумма времени, а не среднее арифметическое скоростей запросов
  const bytesPerSecond = totalSeconds > 0 ? totalBytes / totalSeconds : 0

  return {
    requests: samples.length,
    totalBytes,
    avgSeconds: totalSeconds / samples.length,
    megabytesPerSecond: bytesPerSecond / MEGA,
    megabitsPerSecond: (bytesPerSecond * BITS_IN_BYTE) / MEGA,
  }
}