<script setup lang="ts">
import { api } from '~/utils/api'

const emit = defineEmits<{
  close: []
  created: [project: any]
}>()

const name = ref('')
const supplementary = ref('')
const intro = ref('')
const outro = ref('')
const error = ref('')
const submitting = ref(false)

async function submit() {
  error.value = ''
  if (!name.value.trim()) {
    error.value = '请输入人名'
    return
  }
  submitting.value = true
  try {
    const res = await api.createProject(
      name.value.trim(),
      supplementary.value.trim(),
      intro.value.trim() || undefined,
      outro.value.trim() || undefined,
    )
    if (res.success) {
      emit('created', res.data)
    } else {
      error.value = res.error || '创建失败'
    }
  } catch (e: any) {
    error.value = e.message
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60" @click.self="emit('close')">
    <div class="w-full max-w-lg bg-gray-900 rounded-2xl border border-gray-800 p-6">
      <h2 class="text-lg font-semibold mb-4">新建项目</h2>
      <div class="mb-4">
        <label class="block text-sm text-gray-400 mb-1">人物名称 <span class="text-red-400">*</span></label>
        <input
          v-model="name" type="text"
          class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:border-blue-500"
          placeholder="例如：毛泽东" @keyup.enter="submit"
        />
      </div>
      <div class="mb-4">
        <label class="block text-sm text-gray-400 mb-1">补充说明（选填）</label>
        <textarea
          v-model="supplementary" rows="2"
          class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:border-blue-500 resize-none"
          placeholder="例如：重点讲他的创业经历"
        />
      </div>
      <div class="mb-4">
        <label class="block text-sm text-gray-400 mb-1">开场白（选填，{name} 替换为人物名）</label>
        <input
          v-model="intro" type="text"
          class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:border-blue-500"
          placeholder="大家好，这里是云深不知史，今天我们来讲述{name}"
        />
      </div>
      <div class="mb-4">
        <label class="block text-sm text-gray-400 mb-1">结束语（选填）</label>
        <input
          v-model="outro" type="text"
          class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:border-blue-500"
          placeholder="今天的视频就到这里，欢迎点赞收藏我们下次再见"
        />
      </div>
      <p v-if="error" class="text-red-400 text-sm mb-4">{{ error }}</p>
      <div class="flex gap-3 justify-end">
        <button class="px-4 py-2 text-gray-400 hover:text-gray-200 transition-colors" @click="emit('close')">
          取消
        </button>
        <button
          class="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium transition-colors disabled:opacity-50"
          :disabled="submitting" @click="submit"
        >
          {{ submitting ? '创建中...' : '创建并开始' }}
        </button>
      </div>
    </div>
  </div>
</template>
