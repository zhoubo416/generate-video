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
const emit = defineEmits<{ regenerate: [segIndex: number] }>()

function imageUrl(path: string) {
  if (!path) return ''
  const filename = path.replace(/^images\//, '')
  return `/api/files/${props.projectId}/images/${encodeURIComponent(filename)}?t=${Date.now()}`
}

function imgProgress(segIndex: number, imgIndex: number): ImgProgress | undefined {
  return props.progress[`${segIndex}_${imgIndex}`]
}
</script>

<template>
  <div class="bg-gray-900 rounded-xl border border-gray-800 p-6">
    <h3 class="font-semibold mb-4">图片预览</h3>
    <div class="space-y-6">
      <div v-for="seg in segments" :key="seg.index" class="border-b border-gray-800 pb-4 last:border-0">
        <div class="flex items-center justify-between mb-2">
          <h4 class="text-sm font-medium">{{ seg.index + 1 }}. {{ seg.title }}</h4>
          <button
            class="px-2 py-1 bg-gray-800 rounded text-xs hover:bg-gray-700 transition-colors"
            @click="emit('regenerate', seg.index)"
          >
            重生成全部
          </button>
        </div>
        <div class="grid grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
          <template v-for="(path, imgIdx) in (seg.imagePaths || [])" :key="imgIdx">
            <div v-if="path" class="rounded border border-gray-700 overflow-hidden">
              <img :src="imageUrl(path)" class="w-full aspect-video object-cover" />
              <div class="p-1 text-[10px] text-gray-500 text-center">{{ imgIdx + 1 }}</div>
            </div>
          </template>
          <template v-for="imgIdx in ((seg.imagePrompts || []).length - (seg.imagePaths || []).length)" :key="'p'+imgIdx">
            <div class="aspect-video flex items-center justify-center bg-gray-800 rounded border border-gray-700 text-gray-600 text-[10px]">
              <span v-if="imgProgress(seg.index, (seg.imagePaths || []).length + imgIdx - 1)?.status === 'processing'">生成中...</span>
              <span v-else-if="imgProgress(seg.index, (seg.imagePaths || []).length + imgIdx - 1)?.status === 'error'" class="text-red-400">失败</span>
              <span v-else>待生成</span>
            </div>
          </template>
        </div>
        <p class="text-[10px] text-gray-500 mt-1">{{ (seg.imagePaths || []).length }}/{{ (seg.imagePrompts || []).length }} 张</p>
      </div>
    </div>
  </div>
</template>
