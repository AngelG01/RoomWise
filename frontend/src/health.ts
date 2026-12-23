export async function checkHealth(baseUrl: string, signal: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/health/`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      cache: 'no-store',
    })
    return response.ok && (await response.json())?.status === 'ok'
  } catch {
    return false
  }
}
