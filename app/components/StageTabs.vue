<script setup lang="ts">
const props = defineProps<{ current: string; stageOrder: string[] }>()
const emit = defineEmits<{ select: [stage: string] }>()

const labels: Record<string, string> = {
  new: '准备', outline: '纲要', script: '文案', images: '图片', audio: '音频', draft: '草稿', done: '完成',
}

const currentIdx = computed(() => props.stageOrder.indexOf(props.current))

function isPast(stage: string) {
  const idx = props.stageOrder.indexOf(stage)
  return idx >= 0 && idx < currentIdx.value
}

function isFuture(stage: string) {
  const idx = props.stageOrder.indexOf(stage)
  return idx > currentIdx.value
}
</script>

<template>
  <nav class="flex flex-col gap-1 w-36">
    <div v-for="stage in stageOrder" :key="stage"
      class="px-3 py-2 rounded-lg text-sm transition-colors select-none"
      :class="{
        'bg-blue-900/50 text-blue-300 font-medium': stage === current,
        'text-gray-500 hover:text-gray-300 cursor-pointer hover:bg-gray-800/50': isPast(stage),
        'text-gray-700': isFuture(stage),
      }"
      @click="isPast(stage) && emit('select', stage)"
    >
      {{ labels[stage] || stage }}
    </div>
  </nav>
</template>
