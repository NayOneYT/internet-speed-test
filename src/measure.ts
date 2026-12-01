export interface Sample {
  bytes: number // сколько байт тела получено
  ms: number // миллисекунд от начала запроса до конца тела
}

export async function measureOnce(url: URL, timeoutMs: number): Promise<Sample> {
  const startedAt = performance.now()

  const response = await fetch(url, {
    headers: {
      // просим не сжимать ответ, чтобы считать байты, которые реально прошли по сети
      'Accept-Encoding': 'identity'
    },
    // таймаут действует на весь запрос, включая чтение тела
    signal: AbortSignal.timeout(timeoutMs),
  })

  if (!response.ok) {
    await response.body?.cancel() // тело ошибки не нужно, освобождаем соединение
    throw new Error(`HTTP ${response.status} ${response.statusText}`)
  }
  if (response.body === null) {
    throw new Error('сервер вернул ответ без тела')
  }

  // fetch возвращает управление, когда пришли заголовки,
  // поэтому тело нужно дочитать до конца: только тогда ответ полный
  const reader = response.body.getReader()
  let bytes = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.byteLength
  }

  return { bytes, ms: performance.now() - startedAt }
}