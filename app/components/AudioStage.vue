<script setup lang="ts">
const props = defineProps<{
  segments: any[]
  projectId: string
  progress: Record<string, { key: string; segIndex: number; imgIndex: number; status: string; error?: string }>
}>()
const emit = defineEmits<{ regenerate: [segIndex: number] }>()

function audioUrl(seg: any) {
  if (!seg.audioPath) return ''
  const filename = seg.audioPath.replace(/^audio\//, '')
  return `/api/files/${props.projectId}/audio/${encodeURIComponent(filename)}?t=${seg.audioDuration || Date.now()}`
}

function formatDuration(sec: number) {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}
</script>

<template>
  <div class="bg-gray-900 rounded-xl border border-gray-800 p-6">
    <h3 class="font-semibold mb-4">音频预览</h3>
    <div class="space-y-3">
      <div v-for="seg in segments" :key="seg.index" class="flex items-center gap-3 p-3 rounded-lg border border-gray-800">
        <span class="text-xs text-gray-600 w-8">{{ seg.index + 1 }}</span>
        <div class="flex-1 min-w-0">
          <p class="text-sm truncate">{{ seg.title }}</p>
          <p class="text-xs text-gray-500">{{ seg.audioDuration > 0 ? formatDuration(seg.audioDuration) : '--' }} · {{ seg.charCount }} 字</p>
        </div>
        <div v-if="seg.audioPath">
          <audio :src="audioUrl(seg)" controls class="h-8 max-w-[200px]" />
        </div>
        <div v-else class="text-xs text-gray-600">
          <span v-if="progress[String(seg.index)]?.status === 'processing'">生成中...</span>
          <span v-else-if="progress[String(seg.index)]?.status === 'error'" class="text-red-400">失败</span>
          <span v-else>待生成</span>
        </div>
        <button class="text-xs text-blue-400 hover:text-blue-300 shrink-0" @click="emit('regenerate', seg.index)">
          {{ seg.audioPath ? '重生成' : '生成' }}
        </button>
      </div>
    </div>
  </div>
</template>
