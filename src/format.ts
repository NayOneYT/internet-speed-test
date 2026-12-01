const UNITS = ['Б', 'КБ', 'МБ', 'ГБ'] as const

// десятичные единицы: 1 КБ = 1000 Б
export function formatBytes(bytes: number): string {
  let value = bytes
  let unit = 0
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000
    unit++
  }
  return `${unit === 0 ? value : value.toFixed(2)} ${UNITS[unit]}`
}