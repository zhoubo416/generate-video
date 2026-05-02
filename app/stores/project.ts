interface Segment {
  index: number
  title: string
  content: string
  charCount: number
  imagePrompts: string[]
  imagePaths: string[]
  audioPath: string
  audioDuration: number
}

interface Project {
  id: string
  name: string
  supplementary: string
  status: 'new' | 'outline' | 'script' | 'images' | 'audio' | 'draft' | 'done'
  createdAt: string
}

interface ImgProgress {
  key: string
  segIndex: number
  imgIndex: number
  status: 'pending' | 'processing' | 'done' | 'error'
  error?: string
}

export const useProjectStore = defineStore('project', () => {
  const project = ref<Project | null>(null)
  const segments = ref<Segment[]>([])
  const stylePrompt = ref('')
  const outline = ref<any>(null)
  const loading = ref(false)
  const imgProgress = ref<Record<string, ImgProgress>>({})

  let sseController: AbortController | null = null

  async function fetchProject(id: string) {
    loading.value = true
    try {
      const { api } = await import('~/utils/api')
      const res = await api.getProject(id)
      if (res.success && res.data) {
        project.value = res.data.project
        segments.value = res.data.script?.segments || []
        stylePrompt.value = res.data.script?.stylePrompt || ''
        outline.value = res.data.outline || null
      }
    } finally {
      loading.value = false
    }
  }

  async function updateStatus(status: string) {
    if (!project.value) return false
    const { api } = await import('~/utils/api')
    const res = await api.updateStatus(project.value.id, status)
    if (res.success && res.data) {
      project.value = res.data
      return true
    }
    return false
  }

  async function generateOutline(hookType: string) {
    if (!project.value) return
    const { api } = await import('~/utils/api')
    const res = await api.generateOutline(project.value.id, hookType)
    if (res.success && res.data) {
      outline.value = res.data
      project.value!.status = 'outline'
    }
    return res
  }

  async function updateOutline(data: any) {
    if (!project.value) return false
    const { api } = await import('~/utils/api')
    const res = await api.updateOutline(project.value.id, data)
    if (res.success) {
      outline.value = data
    }
    return res.success
  }

  function cancelSSE() {
    if (sseController) {
      sseController.abort()
      sseController = null
    }
  }

  async function generateImages() {
    if (!project.value) return
    const { api } = await import('~/utils/api')

    imgProgress.value = {}
    for (const seg of segments.value) {
      const prompts = seg.imagePrompts || []
      for (let i = 0; i < prompts.length; i++) {
        const key = `${seg.index}_${i}`
        imgProgress.value[key] = { key, segIndex: seg.index, imgIndex: i, status: 'pending' }
      }
    }

    return new Promise<void>((resolve) => {
      sseController = api.generateImagesSSE(
        project.value!.id,
        (data) => {
          imgProgress.value[data.key] = {
            key: data.key,
            segIndex: data.segIndex,
            imgIndex: data.imgIndex,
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
    const { api } = await import('~/utils/api')

    imgProgress.value = {}
    for (const seg of segments.value) {
      imgProgress.value[String(seg.index)] = { key: String(seg.index), segIndex: seg.index, imgIndex: 0, status: 'pending' }
    }

    return new Promise<void>((resolve) => {
      sseController = api.generateAudioSSE(
        project.value!.id,
        (data) => {
          imgProgress.value[data.segIndex] = {
            key: String(data.segIndex),
            segIndex: data.segIndex,
            imgIndex: 0,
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
    const { api } = await import('~/utils/api')
    const seg = segments.value[segIndex]
    const prompts = seg?.imagePrompts || []
    // Set processing for all images in this segment
    for (let i = 0; i < prompts.length; i++) {
      const key = `${segIndex}_${i}`
      imgProgress.value[key] = { key, segIndex, imgIndex: i, status: 'processing' }
    }
    const res = await api.regenerateImage(project.value.id, segIndex)
    if (res.success) {
      await fetchProject(project.value.id)
      // Mark all as done
      for (let i = 0; i < prompts.length; i++) {
        const key = `${segIndex}_${i}`
        imgProgress.value[key] = { key, segIndex, imgIndex: i, status: 'done' }
      }
    } else {
      for (let i = 0; i < prompts.length; i++) {
        const key = `${segIndex}_${i}`
        imgProgress.value[key] = { key, segIndex, imgIndex: i, status: 'error', error: res.error as string }
      }
    }
    return res.success
  }

  async function regenerateAudio(segIndex: number) {
    if (!project.value) return false
    const { api } = await import('~/utils/api')
    imgProgress.value[String(segIndex)] = { key: String(segIndex), segIndex, imgIndex: 0, status: 'processing' }
    const res = await api.regenerateAudio(project.value.id, segIndex)
    if (res.success) {
      imgProgress.value[String(segIndex)] = { key: String(segIndex), segIndex, imgIndex: 0, status: 'done' }
      await fetchProject(project.value.id)
    } else {
      imgProgress.value[String(segIndex)] = { key: String(segIndex), segIndex, imgIndex: 0, status: 'error', error: res.error as string }
    }
    return res.success
  }

  const currentStage = computed(() => project.value?.status || 'new')
  const stageOrder = ['new', 'outline', 'script', 'images', 'audio', 'draft', 'done'] as const

  const canAdvance = computed(() => {
    if (!project.value) return false
    if (project.value.status === 'outline') return outline.value !== null
    if (project.value.status === 'script') return segments.value.length > 0
    if (project.value.status === 'images') return segments.value.every(s => (s.imagePaths || []).length >= (s.imagePrompts || []).length)
    if (project.value.status === 'audio') return segments.value.every(s => s.audioPath)
    return true
  })

  return {
    project, segments, stylePrompt, outline, loading, imgProgress,
    fetchProject, updateStatus, generateImages, generateAudio,
    regenerateImage, regenerateAudio, cancelSSE,
    generateOutline, updateOutline,
    currentStage, stageOrder, canAdvance,
  }
})
