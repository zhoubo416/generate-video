<script setup lang="ts">
import { api } from '~~/utils/api'

const projects = ref<any[]>([])
const showModal = ref(false)

async function loadProjects() {
  const res = await api.listProjects()
  if (res.success) projects.value = res.data || []
}

function onCreated(project: any) {
  showModal.value = false
  navigateTo(`/project/${project.id}`)
}

onMounted(loadProjects)
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-8">
      <h1 class="text-2xl font-semibold">我的项目</h1>
      <button
        class="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium transition-colors"
        @click="showModal = true"
      >
        新建项目
      </button>
    </div>

    <div v-if="projects.length === 0" class="text-center py-20 text-gray-500">
      <p class="text-lg mb-2">暂无项目</p>
      <p>点击「新建项目」开始制作人物介绍视频</p>
    </div>

    <div v-else class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <NuxtLink
        v-for="p in projects"
        :key="p.id"
        :to="`/project/${p.id}`"
        class="block p-5 rounded-xl border border-gray-800 hover:border-gray-600 bg-gray-900 transition-colors"
      >
        <h2 class="text-lg font-medium mb-2">{{ p.name }}</h2>
        <div class="flex items-center gap-3 text-sm text-gray-400">
          <span
            class="px-2 py-0.5 rounded-full text-xs"
            :class="{
              'bg-blue-900 text-blue-300': p.status === 'new',
              'bg-yellow-900 text-yellow-300': p.status === 'script',
              'bg-purple-900 text-purple-300': p.status === 'images',
              'bg-green-900 text-green-300': p.status === 'audio',
              'bg-teal-900 text-teal-300': p.status === 'draft',
              'bg-gray-700 text-gray-300': p.status === 'done',
            }"
          >
            {{ p.status }}
          </span>
          <span>{{ new Date(p.createdAt).toLocaleDateString('zh-CN') }}</span>
        </div>
      </NuxtLink>
    </div>

    <NewProjectModal
      v-if="showModal"
      @close="showModal = false"
      @created="onCreated"
    />
  </div>
</template>
