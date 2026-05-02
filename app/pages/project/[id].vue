<script setup lang="ts">
import { useProjectStore } from '~/stores/project'

const route = useRoute()
const store = useProjectStore()
const { project, segments, loading, currentStage, canAdvance, outline } = storeToRefs(store)

const generating = ref(false)
const error = ref('')
const hookType = ref('撕裂型')

onMounted(() => {
  store.fetchProject(route.params.id as string)
})

async function generateOutline() {
  generating.value = true
  error.value = ''
  try {
    await store.generateOutline(hookType.value)
  } catch (e: any) {
    error.value = e.message
  } finally {
    generating.value = false
  }
}

async function generateScript() {
  generating.value = true
  error.value = ''
  try {
    const { api } = await import('~/utils/api')
    const res = await api.generateScript(project.value!.id)
    if (res.success) {
      // Only advance status if not already at script stage or beyond
      if (project.value!.status === 'outline') {
        await store.updateStatus('script')
      }
      await store.fetchProject(project.value!.id)
    } else {
      error.value = res.error || '文案生成失败'
    }
  } catch (e: any) {
    error.value = e.message
  } finally {
    generating.value = false
  }
}

async function generateImages() {
  generating.value = true
  error.value = ''
  try {
    await store.generateImages()
    await store.fetchProject(project.value!.id)
  } catch (e: any) { error.value = e.message }
  finally { generating.value = false }
}

async function generateAudio() {
  generating.value = true
  error.value = ''
  try {
    await store.generateAudio()
    await store.fetchProject(project.value!.id)
  } catch (e: any) { error.value = e.message }
  finally { generating.value = false }
}

async function generateDraft() {
  generating.value = true
  error.value = ''
  try {
    const { api } = await import('~/utils/api')
    const res = await api.generateDraft(project.value!.id)
    if (res.success) {
      await store.fetchProject(project.value!.id)
    } else { error.value = res.error || '草稿生成失败' }
  } catch (e: any) { error.value = e.message }
  finally { generating.value = false }
}

async function generateSubtitles() {
  generating.value = true
  error.value = ''
  try {
    const { api } = await import('~/utils/api')
    const res = await api.generateSubtitles(project.value!.id)
    if (res.success) {
      // Trigger download
      const blob = new Blob([res.data.content], { type: 'text/plain;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${project.value!.name}_字幕.srt`
      a.click()
      URL.revokeObjectURL(url)
    } else {
      error.value = res.error || '字幕生成失败'
    }
  } catch (e: any) {
    error.value = e.message
  } finally {
    generating.value = false
  }
}

async function advance() {
  const stageMap: Record<string, string> = {
    new: 'outline', outline: 'script', script: 'images', images: 'audio', audio: 'draft', draft: 'done',
  }
  const next = stageMap[currentStage.value]
  if (next) await store.updateStatus(next)
}

async function redoStage() {
  switch (currentStage.value) {
    case 'new': await generateOutline(); break
    case 'outline': await generateOutline(); break
    case 'script': await generateScript(); break
    case 'images': await generateImages(); break
    case 'audio': await generateAudio(); break
    case 'draft': await generateDraft(); break
  }
}
</script>

<template>
  <div v-if="loading" class="text-center py-20 text-gray-500">加载中...</div>
  <div v-else-if="!project" class="text-center py-20 text-gray-500">项目不存在</div>

  <div v-else>
    <div class="flex items-center gap-4 mb-8">
      <NuxtLink to="/" class="text-gray-500 hover:text-gray-300 transition-colors">← 返回</NuxtLink>
      <h1 class="text-2xl font-semibold">{{ project.name }}</h1>
      <span class="px-2 py-0.5 rounded-full text-xs" :class="{
        'bg-blue-900 text-blue-300': currentStage === 'new',
        'bg-indigo-900 text-indigo-300': currentStage === 'outline',
        'bg-yellow-900 text-yellow-300': currentStage === 'script',
        'bg-purple-900 text-purple-300': currentStage === 'images',
        'bg-green-900 text-green-300': currentStage === 'audio',
        'bg-teal-900 text-teal-300': currentStage === 'draft',
        'bg-gray-700 text-gray-300': currentStage === 'done',
      }">{{ currentStage }}</span>
    </div>

    <div class="flex gap-6">
      <StageTabs :current="currentStage" :stage-order="(store.stageOrder as unknown as string[])" class="shrink-0" @select="async (stage) => { await store.updateStatus(stage); await store.fetchProject(project!.id) }" />

      <div class="flex-1 min-w-0">
        <div v-if="currentStage === 'new'" class="bg-gray-900 rounded-xl border border-gray-800 p-8 text-center">
          <p class="text-gray-400 mb-4">选择钩子类型，点击按钮生成九幕叙事纲要</p>
          <div class="flex justify-center gap-3 mb-4">
            <button v-for="ht in ['翻案型', '撕裂型', '谜团型', '代言型']" :key="ht"
              class="px-3 py-1.5 rounded-lg text-sm transition-colors"
              :class="hookType === ht ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'"
              @click="hookType = ht"
            >{{ ht }}</button>
          </div>
          <button
            class="px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-xl font-medium transition-colors disabled:opacity-50"
            :disabled="generating" @click="generateOutline"
          >
            {{ generating ? '生成中...' : '开始生成纲要' }}
          </button>
        </div>

        <!-- Stage: images -->
        <template v-if="currentStage === 'images'">
          <div v-if="!segments.every(s => (s.imagePaths || []).length >= (s.imagePrompts || []).length)" class="bg-gray-900 rounded-xl border border-gray-800 p-8 text-center mb-4">
            <p class="text-gray-400 mb-4">点击按钮开始为每段文案生成配图（约30秒一张）</p>
            <button class="px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-xl font-medium transition-colors disabled:opacity-50" :disabled="generating" @click="generateImages">
              {{ generating ? '生成中...' : '开始生成所有图片' }}
            </button>
          </div>
          <ImagesStage :segments="segments" :project-id="project.id" :progress="store.imgProgress" @regenerate="(idx: number) => store.regenerateImage(idx)" @refresh="store.fetchProject(project!.id)" />
        </template>

        <!-- Stage: audio -->
        <template v-if="currentStage === 'audio'">
          <div v-if="!segments.some(s => s.audioPath)" class="bg-gray-900 rounded-xl border border-gray-800 p-8 text-center mb-4">
            <p class="text-gray-400 mb-4">点击按钮开始为每段文案生成配音</p>
            <button class="px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-xl font-medium transition-colors disabled:opacity-50" :disabled="generating" @click="generateAudio">
              {{ generating ? '生成中...' : '开始生成所有音频' }}
            </button>
          </div>
          <AudioStage :segments="segments" :project-id="project.id" :progress="store.imgProgress" @regenerate="(idx: number) => store.regenerateAudio(idx)" />
          <div class="mt-4 text-center">
            <button class="px-4 py-2 border border-gray-700 hover:border-gray-500 rounded-lg text-gray-300 transition-colors text-sm disabled:opacity-50" :disabled="generating" @click="generateSubtitles">
              {{ generating ? '生成中...' : '下载字幕 (SRT)' }}
            </button>
          </div>
        </template>

        <!-- Stage: draft -->
        <template v-if="currentStage === 'draft'">
          <DraftStage :project-id="project.id" />
          <div class="mt-4 text-center flex gap-3 justify-center">
            <button class="px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-xl font-medium transition-colors disabled:opacity-50" :disabled="generating" @click="generateDraft">
              {{ generating ? '生成中...' : '生成剪映草稿' }}
            </button>
            <button class="px-4 py-2 border border-gray-700 hover:border-gray-500 rounded-lg text-gray-300 transition-colors text-sm disabled:opacity-50" :disabled="generating" @click="generateSubtitles">
              下载字幕
            </button>
          </div>
        </template>

        <OutlineStage v-if="currentStage === 'outline'" :outline="outline" :project-id="project.id" @refresh="store.fetchProject(project.id)" />

        <!-- Stage: script -->
        <template v-if="currentStage === 'script'">
          <div v-if="!segments || segments.length === 0" class="bg-gray-900 rounded-xl border border-gray-800 p-8 text-center mb-4">
            <p class="text-gray-400 mb-4">纲要已确认，点击按钮生成详细口播文案（约2-3分钟）</p>
            <button class="px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-xl font-medium transition-colors disabled:opacity-50" :disabled="generating" @click="generateScript">
              {{ generating ? '生成中...' : '开始生成文案' }}
            </button>
          </div>
          <ScriptStage v-if="segments && segments.length > 0" :segments="segments" :project-id="project.id" :style-prompt="store.stylePrompt" @refresh="store.fetchProject(project.id)" />
        </template>

        <div v-if="currentStage === 'done'" class="bg-gray-900 rounded-xl border border-gray-800 p-8 text-center">
          <p class="text-green-400 text-lg mb-2">草稿生成完毕</p>
          <p class="text-gray-500">请到 data/projects/{{ project.id }}/draft/ 目录找到剪映草稿文件</p>
        </div>

        <p v-if="error" class="mt-4 text-red-400 text-sm">{{ error }}</p>

        <div v-if="currentStage !== 'done' && currentStage !== 'new'" class="mt-6 flex gap-3">
          <button class="px-4 py-2 border border-gray-700 hover:border-gray-500 rounded-lg text-gray-300 transition-colors" :disabled="generating" @click="redoStage">重新生成</button>
          <button class="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium transition-colors disabled:opacity-50" :disabled="!canAdvance || generating" @click="advance">确认进入下一步</button>
        </div>
      </div>
    </div>
  </div>
</template>
