<script setup lang="ts">
const props = defineProps<{ segments: any[]; projectId: string; stylePrompt?: string }>()
const emit = defineEmits<{ refresh: [] }>()

const jsonEditing = ref(false)
const jsonContent = ref('')
const editingSeg = ref<number | null>(null)
const editTitle = ref('')
const editContent = ref('')
const saving = ref(false)

function startSegmentEdit(seg: any) {
  editingSeg.value = seg.index
  editTitle.value = seg.title
  editContent.value = seg.content
}

function cancelSegmentEdit() {
  editingSeg.value = null
}

async function saveSegmentEdit(seg: any) {
  saving.value = true
  try {
    const { api } = await import('~/utils/api')
    const res = await api.updateSegment(props.projectId, seg.index, {
      title: editTitle.value,
      content: editContent.value,
      charCount: editContent.value.length,
    })
    if (res.success) {
      editingSeg.value = null
      emit('refresh')
    }
  } catch (e: any) {
    alert('保存失败: ' + e.message)
  } finally {
    saving.value = false
  }
}

function startJsonEdit() {
  jsonContent.value = JSON.stringify({
    personName: '',
    stylePrompt: props.stylePrompt || '',
    segments: props.segments.map((s: any) => ({
      index: s.index, title: s.title, content: s.content, imagePrompts: s.imagePrompts || [],
    })),
  }, null, 2)
  jsonEditing.value = true
}

async function saveJsonEdit() {
  try {
    const parsed = JSON.parse(jsonContent.value)
    const { api } = await import('~/utils/api')
    await api.updateScript(props.projectId, parsed)
    jsonEditing.value = false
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
      <button class="text-sm text-blue-400 hover:text-blue-300 transition-colors" @click="jsonEditing ? saveJsonEdit() : startJsonEdit()">
        {{ jsonEditing ? '保存 JSON' : '编辑 JSON' }}
      </button>
    </div>

    <!-- JSON editor (full-script mode) -->
    <div v-if="jsonEditing">
      <textarea v-model="jsonContent" class="w-full h-96 px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg font-mono text-sm focus:outline-none focus:border-blue-500" />
    </div>

    <template v-else>
      <div v-if="stylePrompt" class="bg-gray-800 rounded-lg px-3 py-2 text-xs text-gray-400 mb-4">
        <span class="text-gray-500">画风：</span>{{ stylePrompt }}
      </div>

      <div class="space-y-4">
        <div v-for="seg in segments" :key="seg.index" class="border-b border-gray-800 pb-4 last:border-0">
          <!-- View mode -->
          <template v-if="editingSeg !== seg.index">
            <div class="flex items-start justify-between gap-3">
              <div class="flex-1 min-w-0">
                <h4 class="font-medium text-sm mb-1">
                  {{ seg.index + 1 }}. {{ seg.title }}
                  <span class="text-[10px] text-gray-500 ml-2">约{{ estimateDuration(seg.charCount) }}</span>
                </h4>
                <p class="text-gray-300 leading-relaxed whitespace-pre-wrap text-sm">{{ seg.content }}</p>
                <p class="text-[10px] text-gray-600 mt-1">配图：{{ (seg.imagePrompts || []).length }} 张</p>
              </div>
              <button
                class="shrink-0 px-2 py-1 text-[10px] text-gray-500 hover:text-gray-300 border border-gray-700 hover:border-gray-500 rounded transition-colors"
                @click="startSegmentEdit(seg)"
              >
                编辑
              </button>
            </div>
          </template>

          <!-- Edit mode -->
          <template v-else>
            <div class="space-y-3">
              <div class="flex items-center gap-2">
                <span class="text-xs text-gray-500">#{{ seg.index + 1 }}</span>
                <input v-model="editTitle" class="flex-1 px-2 py-1 bg-gray-800 border border-gray-700 rounded text-sm focus:outline-none focus:border-blue-500" />
              </div>
              <textarea v-model="editContent" rows="8" class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm leading-relaxed focus:outline-none focus:border-blue-500 resize-y" />
              <div class="flex gap-2">
                <button
                  class="px-3 py-1 bg-blue-600 hover:bg-blue-700 rounded text-xs transition-colors disabled:opacity-50"
                  :disabled="saving" @click="saveSegmentEdit(seg)"
                >
                  {{ saving ? '保存中...' : '保存' }}
                </button>
                <button class="px-3 py-1 border border-gray-700 hover:border-gray-500 rounded text-xs text-gray-400 transition-colors" @click="cancelSegmentEdit">
                  取消
                </button>
              </div>
            </div>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>
