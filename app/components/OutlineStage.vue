<script setup lang="ts">
const props = defineProps<{ outline: any; projectId: string }>()
const emit = defineEmits<{ refresh: [] }>()

const editing = ref(false)
const editContent = ref('')
const expandedActs = ref<Set<number>>(new Set())

function toggleAct(index: number) {
  if (expandedActs.value.has(index)) {
    expandedActs.value.delete(index)
  } else {
    expandedActs.value.add(index)
  }
}

function startEdit() {
  editContent.value = JSON.stringify(props.outline, null, 2)
  editing.value = true
}

async function saveEdit() {
  try {
    const parsed = JSON.parse(editContent.value)
    const { useProjectStore } = await import('~/stores/project')
    const store = useProjectStore()
    await store.updateOutline(parsed)
    editing.value = false
    emit('refresh')
  } catch (e: any) {
    alert('JSON 格式错误: ' + e.message)
  }
}

const hookTypeLabels: Record<string, string> = {
  '翻案型': '翻案型 — 被钉在历史耻辱柱上，但真相可能完全相反',
  '撕裂型': '撕裂型 — 一手创造巅峰，又一手毁掉它',
  '谜团型': '谜团型 — 做过一件至今无人能解释的事',
  '代言型': '代言型 — 个人命运是一个时代的浓缩',
}
</script>

<template>
  <div class="space-y-6">
    <div v-if="editing">
      <textarea v-model="editContent" class="w-full h-96 px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg font-mono text-sm focus:outline-none focus:border-blue-500" />
      <button class="mt-2 text-sm text-blue-400 hover:text-blue-300 transition-colors" @click="saveEdit">保存</button>
    </div>

    <template v-else>
      <!-- Section 1: Core Settings -->
      <div class="bg-gray-900 rounded-xl border border-gray-800 p-6">
        <h3 class="font-semibold mb-4">全篇核心设定</h3>
        <div class="grid grid-cols-2 gap-4">
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">钩子类型</div>
            <div class="text-sm">{{ hookTypeLabels[outline.hookType] || outline.hookType }}</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">贯穿意象</div>
            <div class="text-sm">{{ outline.coreImagery }}</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3 col-span-2">
            <div class="text-xs text-gray-500 mb-1">一句话钩子</div>
            <div class="text-sm text-gray-200">{{ outline.coreHook }}</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3 col-span-2">
            <div class="text-xs text-gray-500 mb-1">情绪曲线</div>
            <div class="text-sm text-gray-300">{{ outline.emotionalCurve }}</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">预估总字数</div>
            <div class="text-sm">{{ outline.totalWordCount?.toLocaleString() }} 字</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">画风</div>
            <div class="text-sm text-gray-400 truncate">{{ outline.stylePrompt || '默认' }}</div>
          </div>
        </div>
      </div>

      <!-- Section 2: Consistency Checklist -->
      <div class="bg-gray-900 rounded-xl border border-gray-800 p-6" v-if="outline.consistentElements">
        <h3 class="font-semibold mb-4">人物连贯要素</h3>
        <div class="grid grid-cols-2 gap-4">
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">固定称谓</div>
            <div class="text-sm">{{ outline.consistentElements.fixedTitle }}</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">讲述者人设</div>
            <div class="text-sm text-gray-300">{{ outline.consistentElements.narratorPersona }}</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">贯穿意象</div>
            <div class="text-sm">{{ outline.consistentElements['贯穿Imagery'] }}</div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3">
            <div class="text-xs text-gray-500 mb-1">性格关键词</div>
            <div class="flex flex-wrap gap-1 mt-1">
              <span v-for="kw in outline.consistentElements.personalityKeywords" :key="kw" class="px-2 py-0.5 bg-blue-900/50 text-blue-300 rounded text-xs">{{ kw }}</span>
            </div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3 col-span-2">
            <div class="text-xs text-gray-500 mb-1">口语禁区</div>
            <div class="flex flex-wrap gap-1 mt-1">
              <span v-for="w in outline.consistentElements.bannedWords" :key="w" class="px-2 py-0.5 bg-red-900/50 text-red-300 rounded text-xs">{{ w }}</span>
            </div>
          </div>
          <div class="bg-gray-800 rounded-lg p-3 col-span-2">
            <div class="text-xs text-gray-500 mb-1">专属细节要求</div>
            <div class="text-sm text-gray-300">{{ outline.consistentElements.chapterSpecifics }}</div>
          </div>
        </div>
      </div>

      <!-- Section 3: Nine-Act Cards -->
      <div class="bg-gray-900 rounded-xl border border-gray-800 p-6">
        <h3 class="font-semibold mb-4">九幕纲要</h3>
        <div class="space-y-3">
          <div v-for="act in outline.acts" :key="act.index" class="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
            <button class="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-gray-750 transition-colors" @click="toggleAct(act.index)">
              <span class="text-blue-400 font-mono text-sm">0{{ act.index }}</span>
              <span class="font-medium flex-1">{{ act.title }}</span>
              <span class="text-xs text-gray-500 truncate max-w-48">{{ act.coreTopic }}</span>
              <span class="text-gray-500 text-xs">{{ expandedActs.has(act.index) ? '收起' : '展开' }}</span>
            </button>
            <div v-if="expandedActs.has(act.index)" class="px-4 pb-4 space-y-3 border-t border-gray-700 pt-3">
              <div>
                <div class="text-xs text-gray-500 mb-1">叙事任务</div>
                <div class="text-sm text-gray-300">{{ act.narrativeTask }}</div>
              </div>
              <div>
                <div class="text-xs text-gray-500 mb-1">核心议题</div>
                <div class="text-sm text-gray-200">{{ act.coreTopic }}</div>
              </div>
              <div>
                <div class="text-xs text-gray-500 mb-1">讲述重点</div>
                <div class="text-sm text-gray-300 whitespace-pre-wrap">{{ act.storytellingFocus }}</div>
              </div>
              <div>
                <div class="text-xs text-gray-500 mb-1">史料锚点</div>
                <div class="text-sm text-yellow-400/80">{{ act.historicalAnchor }}</div>
              </div>
              <div v-if="act.visualPrompt">
                <div class="text-xs text-gray-500 mb-1">临场还原点</div>
                <div class="text-sm text-purple-400/80">{{ act.visualPrompt }}</div>
              </div>
              <div>
                <div class="text-xs text-gray-500 mb-1">下幕钩子</div>
                <div class="text-sm text-blue-400/80">{{ act.nextHook }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- Bottom Bar -->
    <div class="flex gap-3">
      <button class="px-4 py-2 border border-gray-700 hover:border-gray-500 rounded-lg text-gray-300 transition-colors text-sm" @click="editing ? saveEdit() : startEdit()">
        {{ editing ? '保存 JSON' : '编辑 JSON' }}
      </button>
    </div>
  </div>
</template>
