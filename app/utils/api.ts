interface ApiResponse<T = any> {
  success: boolean
  data?: T
  error?: string
}

const BASE = '/api'

async function request<T>(url: string, options?: RequestInit): Promise<ApiResponse<T>> {
  const res = await fetch(`${BASE}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) {
    const errText = await res.text()
    return { success: false, error: errText || `HTTP ${res.status}` }
  }
  return res.json()
}

export const api = {
  listProjects: () => request<any[]>('/projects'),

  createProject: (name: string, supplementary: string, intro?: string, outro?: string) =>
    request<any>('/projects', {
      method: 'POST',
      body: JSON.stringify({ name, supplementary, intro, outro }),
    }),

  getProject: (id: string) => request<any>(`/projects/${id}`),

  updateScript: (id: string, script: any) =>
    request(`/projects/${id}/script`, {
      method: 'PUT',
      body: JSON.stringify(script),
    }),

  updateSegment: (id: string, segIndex: number, updates: any) =>
    request(`/projects/${id}/script/${segIndex}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    }),

  updateStatus: (id: string, status: string) =>
    request(`/projects/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),

  generateOutline: (id: string, hookType: string) =>
    request<any>(`/projects/${id}/generate/outline`, {
      method: 'POST',
      body: JSON.stringify({ hookType }),
    }),

  updateOutline: (id: string, outline: any) =>
    request(`/projects/${id}/outline`, {
      method: 'PUT',
      body: JSON.stringify(outline),
    }),

  generateSubtitles: (id: string) =>
    request<any>(`/projects/${id}/generate/subtitles`, { method: 'POST' }),

  generateScript: (id: string) =>
    request<any>(`/projects/${id}/generate/script`, { method: 'POST' }),

  generateDraft: (id: string) =>
    request<any>(`/projects/${id}/generate/draft`, { method: 'POST' }),

  generateImagesSSE: (id: string, onProgress: (data: any) => void, onComplete: (data: any) => void) => {
    return fetchSSE(`/projects/${id}/generate/images`, onProgress, onComplete)
  },

  generateAudioSSE: (id: string, onProgress: (data: any) => void, onComplete: (data: any) => void) => {
    return fetchSSE(`/projects/${id}/generate/audio`, onProgress, onComplete)
  },

  regenerateImage: (id: string, segIndex: number) =>
    request<any>(`/projects/${id}/generate/images/${segIndex}`, { method: 'POST' }),

  regenerateAudio: (id: string, segIndex: number) =>
    request<any>(`/projects/${id}/generate/audio/${segIndex}`, { method: 'POST' }),
}

function fetchSSE(
  url: string,
  onProgress: (data: any) => void,
  onComplete: (data: any) => void,
): AbortController {
  const controller = new AbortController()

  fetch(`${BASE}${url}`, {
    method: 'POST',
    headers: { Accept: 'text/event-stream' },
    signal: controller.signal,
  }).then(async (res) => {
    if (!res.ok || !res.body) {
      onComplete({ finished: true, totalDone: 0, totalFailed: 1, error: `HTTP ${res.status}` })
      return
    }
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let eventType = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''
      for (const line of lines) {
        if (line.startsWith('event: ')) {
          eventType = line.slice(7).trim()
          continue
        }
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6))
            if (eventType === 'complete' || data.finished !== undefined) {
              onComplete(data)
            } else {
              onProgress(data)
            }
            eventType = ''
          } catch {}
        }
      }
    }
  }).catch((err) => {
    if (err.name !== 'AbortError') {
      onComplete({ finished: true, totalDone: 0, totalFailed: 1, error: err.message })
    }
  })

  return controller
}
