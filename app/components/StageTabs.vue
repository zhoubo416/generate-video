<script setup lang="ts">
defineProps<{ current: string; stageOrder: string[] }>()

const labels: Record<string, string> = {
  new: '准备', outline: '纲要', script: '文案', images: '图片', audio: '音频', draft: '草稿', done: '完成',
}
</script>

<template>
  <nav class="flex flex-col gap-1 w-36">
    <div v-for="stage in stageOrder" :key="stage"
      class="px-3 py-2 rounded-lg text-sm transition-colors"
      :class="{
        'bg-blue-900/50 text-blue-300 font-medium': stage === current,
        'text-gray-600': stage !== current,
      }"
    >
      {{ labels[stage] || stage }}
    </div>
  </nav>
</template>
