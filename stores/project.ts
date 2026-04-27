interface Segment {
  index: number
  title: string
  content: string
  charCount: number
  imagePrompt: string
  imagePath: string
  audioPath: string
  audioDuration: number
}

interface Project {
  id: string
  name: string
  supplementary: string
  status: 'new' | 'script' | 'images' | 'audio' | 'draft' | 'done'
  createdAt: string
}

interface SegProgress {
  segIndex: number
  status: 'pending' | 'processing' | 'done' | 'error'
  error?: string
}

export const useProjectStore = defineStore('project', () => {
  const project = ref<Project | null>(null)
  const segments = ref<Segment[]>([])
  const loading = ref(false)
  const segProgress = ref<Record<number, SegProgress>>({})

  let sseController: AbortController | null = null

  async function fetchProject(id: string) {
    loading.value = true
    try {
      const { api } = await import('~~/utils/api')
      const res = await api.getProject(id)
      if (res.success && res.data) {
        project.value = res.data.project
        segments.value = res.data.script?.segments || []
      }
    } finally {
      loading.value = false
    }
  }

  async function updateStatus(status: string) {
    if (!project.value) return false
    const { api } = await import('~~/utils/api')
    const res = await api.updateStatus(project.value.id, status)
    if (res.success && res.data) {
      project.value = res.data
      return true
    }
    return false
  }

  function cancelSSE() {
    if (sseController) {
      sseController.abort()
      sseController = null
    }
  }

  async function generateImages() {
    if (!project.value) return
    const { api } = await import('~~/utils/api')

    segProgress.value = {}
    for (const seg of segments.value) {
      segProgress.value[seg.index] = { segIndex: seg.index, status: 'pending' }
    }

    return new Promise<void>((resolve) => {
      sseController = api.generateImagesSSE(
        project.value!.id,
        (data) => {
          segProgress.value[data.segIndex] = {
            segIndex: data.segIndex,
            status: data.status,
            error: data.error,
          }
          fetchProject(project.value!.id)
        },
        (data) => {
          sseController = null
          fetchProject(project.value!.id)
          resolve()
        },
      )
    })
  }

  async function generateAudio() {
    if (!project.value) return
    const { api } = await import('~~/utils/api')

    segProgress.value = {}
    for (const seg of segments.value) {
      segProgress.value[seg.index] = { segIndex: seg.index, status: 'pending' }
    }

    return new Promise<void>((resolve) => {
      sseController = api.generateAudioSSE(
        project.value!.id,
        (data) => {
          segProgress.value[data.segIndex] = {
            segIndex: data.segIndex,
            status: data.status,
            error: data.error,
          }
          fetchProject(project.value!.id)
        },
        (data) => {
          sseController = null
          fetchProject(project.value!.id)
          resolve()
        },
      )
    })
  }

  async function regenerateImage(segIndex: number) {
    if (!project.value) return false
    const { api } = await import('~~/utils/api')
    segProgress.value[segIndex] = { segIndex, status: 'processing' }
    const res = await api.regenerateImage(project.value.id, segIndex)
    if (res.success) {
      segProgress.value[segIndex] = { segIndex, status: 'done' }
      await fetchProject(project.value.id)
    } else {
      segProgress.value[segIndex] = { segIndex, status: 'error', error: res.error }
    }
    return res.success
  }

  async function regenerateAudio(segIndex: number) {
    if (!project.value) return false
    const { api } = await import('~~/utils/api')
    segProgress.value[segIndex] = { segIndex, status: 'processing' }
    const res = await api.regenerateAudio(project.value.id, segIndex)
    if (res.success) {
      segProgress.value[segIndex] = { segIndex, status: 'done' }
      await fetchProject(project.value.id)
    } else {
      segProgress.value[segIndex] = { segIndex, status: 'error', error: res.error }
    }
    return res.success
  }

  const currentStage = computed(() => project.value?.status || 'new')
  const stageOrder = ['new', 'script', 'images', 'audio', 'draft', 'done'] as const

  const canAdvance = computed(() => {
    if (!project.value) return false
    if (project.value.status === 'script') return segments.value.length > 0
    if (project.value.status === 'images') return segments.value.every(s => s.imagePath)
    if (project.value.status === 'audio') return segments.value.every(s => s.audioPath)
    return true
  })

  return {
    project, segments, loading, segProgress,
    fetchProject, updateStatus, generateImages, generateAudio,
    regenerateImage, regenerateAudio, cancelSSE,
    currentStage, stageOrder, canAdvance,
  }
})
