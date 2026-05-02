<script setup lang="ts">
interface ImgProgress {
  key: string
  segIndex: number
  imgIndex: number
  status: string
  error?: string
}

const props = defineProps<{
  segments: any[]
  projectId: string
  progress: Record<string, ImgProgress>
}>()
const emit = defineEmits<{ regenerate: [segIndex: number]; refresh: [] }>()

const uploading = ref<Record<string, boolean>>({})

function imageUrl(path: string) {
  if (!path) return ''
  const filename = path.replace(/^images\//, '')
  return `/api/files/${props.projectId}/images/${encodeURIComponent(filename)}?t=${Date.now()}`
}

function imgProgress(segIndex: number, imgIndex: number): ImgProgress | undefined {
  return props.progress[`${segIndex}_${imgIndex}`]
}

async function copyPrompt(prompt: string) {
  try {
    await navigator.clipboard.writeText(prompt)
  } catch {
    // fallback
    const el = document.createElement('textarea')
    el.value = prompt
    document.body.appendChild(el)
    el.select()
    document.execCommand('copy')
    document.body.removeChild(el)
  }
}

async function uploadImage(segIndex: number, imgIndex: number) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return

    const key = `${segIndex}_${imgIndex}`
    uploading.value[key] = true

    try {
      const formData = new FormData()
      formData.append('segIndex', String(segIndex))
      formData.append('imgIndex', String(imgIndex))
      formData.append('file', file)

      const res = await fetch(`/api/projects/${props.projectId}/images/upload`, {
        method: 'POST',
        body: formData,
      })
      if (res.ok) {
        emit('refresh')
      }
    } catch (e: any) {
      console.error('Upload failed:', e)
    } finally {
      uploading.value[key] = false
    }
  }
  input.click()
}
</script>

<template>
  <div class="bg-gray-900 rounded-xl border border-gray-800 p-6">
    <h3 class="font-semibold mb-4">图片预览</h3>
    <div class="space-y-8">
      <div v-for="seg in segments" :key="seg.index" class="border-b border-gray-800 pb-6 last:border-0">
        <div class="flex items-center justify-between mb-3">
          <h4 class="text-sm font-medium">{{ seg.index + 1 }}. {{ seg.title }}</h4>
          <button
            class="px-2 py-1 bg-gray-800 rounded text-xs hover:bg-gray-700 transition-colors"
            @click="emit('regenerate', seg.index)"
          >
            重生成全部
          </button>
        </div>

        <!-- Per-prompt cards -->
        <div class="space-y-3">
          <div v-for="(prompt, imgIdx) in (seg.imagePrompts || [])" :key="imgIdx"
            class="flex gap-3 bg-gray-800/50 rounded-lg p-3 border border-gray-700/50"
          >
            <!-- Image preview or placeholder -->
            <div class="w-40 shrink-0">
              <img v-if="(seg.imagePaths || [])[imgIdx]" :src="imageUrl((seg.imagePaths || [])[imgIdx])"
                class="w-full aspect-video object-cover rounded border border-gray-700" />
              <div v-else class="w-full aspect-video flex items-center justify-center bg-gray-800 rounded border border-gray-700 text-gray-500 text-xs">
                <span v-if="imgProgress(seg.index, imgIdx)?.status === 'processing'">生成中...</span>
                <span v-else-if="imgProgress(seg.index, imgIdx)?.status === 'error'" class="text-red-400">失败</span>
                <span v-else>待生成</span>
              </div>
            </div>

            <!-- Prompt + upload -->
            <div class="flex-1 min-w-0 flex flex-col justify-between">
              <div>
                <div class="text-[10px] text-gray-500 mb-1">提示词 {{ imgIdx + 1 }}</div>
                <p class="text-xs text-gray-400 leading-relaxed line-clamp-3">{{ prompt }}</p>
              </div>
              <div class="flex gap-2 mt-2">
                <button
                  class="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded text-[10px] text-gray-300 transition-colors"
                  @click="copyPrompt(prompt)"
                >
                  复制
                </button>
                <button
                  class="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded text-[10px] text-gray-300 transition-colors"
                  :disabled="uploading[`${seg.index}_${imgIdx}`]"
                  @click="uploadImage(seg.index, imgIdx)"
                >
                  {{ uploading[`${seg.index}_${imgIdx}`] ? '上传中...' : '本地上传' }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <p class="text-[10px] text-gray-500 mt-2">{{ (seg.imagePaths || []).filter(Boolean).length }}/{{ (seg.imagePrompts || []).length }} 张</p>
      </div>
    </div>
  </div>
</template>
