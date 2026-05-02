<script setup lang="ts">
const props = defineProps<{ segments: any[]; projectId: string; stylePrompt?: string }>()
const emit = defineEmits<{ refresh: [] }>()

const editing = ref(false)
const editContent = ref('')

function startEdit() {
  editContent.value = JSON.stringify({
    personName: '',
    stylePrompt: props.stylePrompt || '',
    segments: props.segments.map(s => ({
      index: s.index, title: s.title, content: s.content, imagePrompts: s.imagePrompts || [],
    })),
  }, null, 2)
  editing.value = true
}

async function saveEdit() {
  try {
    const parsed = JSON.parse(editContent.value)
    const { api } = await import('~/utils/api')
    await api.updateScript(props.projectId, parsed)
    editing.value = false
    emit('refresh')
  } catch (e: any) {
    alert('JSON 格式错误: ' + e.message)
  }
}

function estimateDuration(charCount: number) {
  const seconds = Math.round(charCount / 4)
  return `${Math.floor(seconds / 60)}分${seconds % 60}秒`
}
</script>

<template>
  <div class="bg-gray-900 rounded-xl border border-gray-800 p-6">
    <div class="flex items-center justify-between mb-4">
      <h3 class="font-semibold">文案预览</h3>
      <button class="text-sm text-blue-400 hover:text-blue-300 transition-colors" @click="editing ? saveEdit() : startEdit()">
        {{ editing ? '保存' : '编辑' }}
      </button>
    </div>
    <div v-if="editing">
      <textarea v-model="editContent" class="w-full h-96 px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg font-mono text-sm focus:outline-none focus:border-blue-500" />
    </div>
    <div v-else class="space-y-6">
      <div v-if="stylePrompt" class="bg-gray-800 rounded-lg px-3 py-2 text-xs text-gray-400 mb-4">
        <span class="text-gray-500">画风：</span>{{ stylePrompt }}
      </div>
      <div v-for="seg in segments" :key="seg.index" class="border-b border-gray-800 pb-4 last:border-0">
        <h4 class="font-medium text-lg mb-1">{{ seg.index + 1 }}. {{ seg.title }} <span class="text-xs text-gray-500 ml-2">约{{ estimateDuration(seg.charCount) }}</span></h4>
        <p class="text-gray-300 leading-relaxed whitespace-pre-wrap">{{ seg.content }}</p>
        <p class="text-xs text-gray-600 mt-2">配图：({{ seg.imagePrompts?.length || 0 }} 张) {{ (seg.imagePrompts || [])[0] || '' }}</p>
      </div>
    </div>
  </div>
</template>
