<script setup lang="ts">
const props = defineProps<{
  segments: any[]
  projectId: string
  progress: Record<number, { segIndex: number; status: string; error?: string }>
}>()
const emit = defineEmits<{ regenerate: [segIndex: number] }>()

function imageUrl(seg: any) {
  if (!seg.imagePath) return ''
  const filename = seg.imagePath.replace(/^images\//, '')
  return `/api/files/${props.projectId}/images/${encodeURIComponent(filename)}?t=${Date.now()}`
}
</script>

<template>
  <div class="bg-gray-900 rounded-xl border border-gray-800 p-6">
    <h3 class="font-semibold mb-4">图片预览</h3>
    <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
      <div v-for="seg in segments" :key="seg.index" class="rounded-lg border border-gray-800 overflow-hidden">
        <div v-if="seg.imagePath" class="relative">
          <img :src="imageUrl(seg)" :alt="seg.title" class="w-full aspect-video object-cover" />
          <button class="absolute top-2 right-2 px-2 py-1 bg-gray-900/80 rounded text-xs hover:bg-gray-900 transition-colors" @click="emit('regenerate', seg.index)">重生成</button>
        </div>
        <div v-else class="aspect-video flex items-center justify-center bg-gray-800 text-gray-600 text-sm">
          <span v-if="progress[seg.index]?.status === 'processing'">生成中...</span>
          <span v-else-if="progress[seg.index]?.status === 'error'" class="text-red-400">失败: {{ progress[seg.index]?.error }}</span>
          <span v-else>待生成</span>
        </div>
        <div class="p-2 text-xs text-gray-400 truncate">{{ seg.title }}</div>
      </div>
    </div>
  </div>
</template>
