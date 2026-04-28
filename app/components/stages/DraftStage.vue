<script setup lang="ts">
defineProps<{ projectId: string }>()
</script>

<template>
  <div class="bg-gray-900 rounded-xl border border-gray-800 p-8 text-center">
    <h3 class="font-semibold mb-2">生成剪映草稿</h3>
    <p class="text-gray-500 text-sm mb-4">草稿将生成到 data/projects/{{ projectId }}/draft/ 目录，在剪映中打开即可导出视频</p>
  </div>
</template>
