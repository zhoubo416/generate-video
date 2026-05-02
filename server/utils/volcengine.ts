const ARK_BASE = 'https://ark.cn-beijing.volces.com/api/v3'
const TTS_BASE = 'https://openspeech.bytedance.com/api/v1'
const DEEPSEEK_BASE = 'https://api.deepseek.com/v1'

interface RetryConfig { maxRetries: number; baseDelayMs: number }
const defaultRetry: RetryConfig = { maxRetries: 3, baseDelayMs: 2000 }

async function retryFetch(url: string, options: RequestInit, retry = defaultRetry): Promise<Response> {
  let lastError: Error | null = null
  for (let i = 0; i <= retry.maxRetries; i++) {
    try {
      const res = await fetch(url, options)
      // Retry on rate limits and server errors
      if (!res.ok && (res.status === 429 || res.status >= 500)) {
        lastError = new Error(`HTTP ${res.status}`)
        if (i < retry.maxRetries) {
          await new Promise(r => setTimeout(r, retry.baseDelayMs * Math.pow(2, i)))
          continue
        }
      }
      return res
    } catch (err) {
      lastError = err as Error
      if (i < retry.maxRetries) {
        await new Promise(r => setTimeout(r, retry.baseDelayMs * Math.pow(2, i)))
      }
    }
  }
  throw lastError ?? new Error('Request failed after retries')
}

function getArkApiKey(): string {
  const config = useRuntimeConfig()
  return config.arkApiKey as string
}

function getImageModel(): string {
  const config = useRuntimeConfig()
  return (config.arkImageModel as string) || 'doubao-seedream-4-5-251128'
}

function getDeepseekApiKey(): string {
  const config = useRuntimeConfig()
  return config.deepseekApiKey as string
}

function getDeepseekModel(): string {
  const config = useRuntimeConfig()
  return (config.deepseekModel as string) || 'deepseek-chat'
}

export async function generateNineActOutline(
  personName: string,
  supplementary: string,
  hookType: string,
): Promise<any> {
  const systemPrompt = `你是一个专业的视频文案策划，专注于人物志长视频创作。

请使用"人物志·九幕叙事"结构为目标人物设计完整的分幕纲要。

全篇核心钩子类型：${hookType}

九幕结构模板：
1. 定场钩子 — 不讲出生，直接切入最反常/最戏剧性的瞬间，25秒内制造悬念
2. 前史烙印 — 快速交代童年/青年决定性格的关键事件，解释第一幕伏笔
3. 第一道分水岭 — 人生第一次重大抉择或变故，从此走上某条不归路
4. 巅峰时刻（高光面）— 最辉煌的成就，史料与场景并重
5. 巅峰时刻（阴影面）— 同一时期埋下的隐患、性格缺陷、隐秘暗流
6. 命运转折点 — 全篇高潮，从神坛或深渊推向另一端的关键事件
7. 终局时刻 — 生命最后阶段，需有史料支撑的细节
8. 身后回响 — 死后影响：被神化还是被妖魔化？后世如何评价
9. 定场回响 — 呼应第一幕，从个体升维到时代或人性

风格要求：
- 每幕结尾必须预设一句面向观众的设问钩子
- 每幕指定至少一处需引用的史料或数据来源
- 隔幕标注"临场还原点"——用沉浸式场景描写，但必须基于史料记载，不得凭空虚构
- 口语化讲述风格（老高与小茉式），保持庄重感

史实准确性要求（必须严格遵守）：
- 所有事件必须发生在正确的时间段和地点，禁止张冠李戴
- 人物的著作、言论、行为必须与生平阶段对应，禁止将不同时期的言行混为一谈
- 临场还原只能描写史料中明确记载的场景细节，不得虚构"他在狱中奋笔疾书"等无史料依据的戏剧化桥段
- 如史料对某段时期记载简略，应如实说明"这段时期的记载不多"，而非自行编造
- 时间线前后矛盾是硬伤，务必交叉验证各幕之间的事件顺序

输出严格JSON格式，不要额外文字：
{
  "hookType": "${hookType}",
  "coreHook": "全篇一句话钩子",
  "personName": "${personName}",
  "emotionalCurve": "情绪曲线预设描述",
  "coreImagery": "贯穿全篇的核心意象",
  "totalWordCount": 8000,
  "stylePrompt": "",
  "consistentElements": {
    "fixedTitle": "统一称谓",
    "personalityKeywords": ["关键词1", "关键词2"],
    "贯穿Imagery": "与coreImagery相同",
    "bannedWords": ["禁用词1"],
    "narratorPersona": "讲述者人设描述",
    "chapterSpecifics": "各幕专属细节要求"
  },
  "acts": [
    {
      "index": 1,
      "title": "幕标题",
      "narrativeTask": "叙事任务",
      "coreTopic": "核心议题",
      "wordCount": 800,
      "historicalAnchor": "史料锚点",
      "storytellingFocus": "讲述重点",
      "nextHook": "下幕钩子设问"
    }
  ]
}`

  const userPrompt = `请为 ${personName} 设计九幕叙事纲要，确保总字数达到8000-10000字。${supplementary ? `补充要求：${supplementary}` : ''}`

  return await _callDeepSeek(systemPrompt, userPrompt)
}

export async function generateActContent(
  act: { index: number; title: string; narrativeTask: string; coreTopic: string;
         wordCount: number; historicalAnchor: string; storytellingFocus: string;
         visualPrompt?: string; nextHook: string },
  outline: { hookType: string; coreHook: string; personName: string;
             emotionalCurve: string; coreImagery: string;
             consistentElements: any; stylePrompt: string },
  previousActEnding?: string,
): Promise<any> {
  const systemPrompt = `你是"老高与小茉"式口播文案撰写人。文案风格要求：
- 口语化、像朋友聊天，使用"咱们""你想啊""为什么呢""没想到吧"等口吻
- 每段开头用一个钩子或悬念抓住观众
- 叙述要有情绪起伏：铺垫→转折→揭示，像讲故事不是念课本
- 适当加入个人感受
- 语言简洁有力，避免官腔、学术腔、套话

视频画面采用张择端《清明上河图》风格——工笔线描、淡彩设色、散点透视、绢本质感。

史实准确性要求（必须严格遵守）：
- 所有事件的时间、地点必须与史料一致，禁止将不同时期的事件混为一谈
- 人物的著作必须放在正确的生平阶段。例如：韩非的《孤愤》《五蠹》写于在韩国不得志时期，而非入秦后在狱中所作
- 不得虚构场景细节。如果史料没有记载某场景的具体环境，不要自行添加"窗外的雨声""昏暗的烛光"等描写
- 道具、服饰、建筑必须符合人物所处朝代和身份
- 如涉及具体引文，必须是真实存在的原文（可做白话转译）

按照指定字数生成文案。按30秒口播配一张英文prompt，每张prompt须描述符合人物所处朝代的服饰、建筑、器物。
严格输出JSON，不要额外文字。

JSON格式：
{
  "segments": [
    { "title": "子段标题", "content": "口播文案...", "imagePrompts": ["prompt1", "prompt2", ...] }
  ]
}`

  let userPrompt = `【全篇信息】
核心钩子（${outline.hookType}）：${outline.coreHook}
人物：${outline.personName}
贯穿意象：${outline.coreImagery}
情绪曲线：${outline.emotionalCurve}

【连贯要素】
统一称谓：${outline.consistentElements.fixedTitle}
性格关键词：${outline.consistentElements.personalityKeywords.join('、')}
禁用词：${outline.consistentElements.bannedWords.join('、')}
讲述者人设：${outline.consistentElements.narratorPersona}
专属细节：${outline.consistentElements.chapterSpecifics}

【当前幕次】
第${act.index}幕：${act.title}
叙事任务：${act.narrativeTask}
核心议题：${act.coreTopic}
讲述重点：${act.storytellingFocus}
史料锚点（必须引用）：${act.historicalAnchor}
${act.visualPrompt ? `临场还原点：${act.visualPrompt}` : ''}
目标字数：${act.wordCount}字
下幕钩子（结尾必须植入此设问）：${act.nextHook}`

  if (previousActEnding) {
    userPrompt += `\n\n【前情提要】${previousActEnding}`
  }

  userPrompt += `\n\n请用老高与小茉的风格撰写本幕口播文案。务必严格依据上述史料锚点叙述，不得偏离史实。`

  return await _callDeepSeek(systemPrompt, userPrompt)
}

export async function generateChapter(
  chapter: { title: string; summary: string },
  coveredTopics?: string,
) {
  const systemPrompt = `你是"老高与小茉"式口播文案撰写人。文案风格要求：
- 口语化、像朋友聊天，使用"咱们""你想啊""为什么呢""没想到吧"等口吻
- 每段开头用一个钩子或悬念抓住观众："这件事背后藏着一个天大的秘密..."
- 叙述要有情绪起伏：铺垫→转折→揭示，像讲故事不是念课本
- 适当加入个人感受："我第一次知道这件事的时候，真的被震撼到了"
- 每章结尾留一个悬念或问题，引导观众继续看下一章
- 语言简洁有力，避免官腔、学术腔、套话

视频画面采用张择端《清明上河图》风格——工笔线描、淡彩设色、散点透视、绢本质感。
本章约2-3分钟（约500-800字中文）。分为3-5个子段。
按30秒口播配一张英文prompt，每张prompt须描述符合人物所处朝代的服饰、建筑、器物。
严格输出JSON，不要额外文字。

JSON格式：
{
  "segments": [
    { "title": "子段标题", "content": "口播文案...", "imagePrompts": ["prompt1", "prompt2", ...] }
  ]
}`

  let userPrompt = `章节标题：${chapter.title}\n要讲的内容：${chapter.summary}`
  if (coveredTopics) {
    userPrompt += `\n\n【已讲过的内容，请勿重复】：${coveredTopics}`
  }
  userPrompt += `\n\n请用老高与小茉的风格撰写本章口播文案。`
  return await _callDeepSeek(systemPrompt, userPrompt)
}

async function _callDeepSeek(systemPrompt: string, userPrompt: string): Promise<any> {
  const res = await retryFetch(`${DEEPSEEK_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${getDeepseekApiKey()}`,
    },
    body: JSON.stringify({
      model: getDeepseekModel(),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      response_format: { type: 'json_object' },
      max_tokens: 8192,
    }),
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`DeepSeek API error ${res.status}: ${errText}`)
  }

  const data = await res.json() as any
  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error('Empty response from LLM')

  const jsonMatch = content.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('No JSON found in LLM response')
  return JSON.parse(jsonMatch[0])
}

export async function generateImage(prompt: string): Promise<ArrayBuffer> {
  const res = await retryFetch(`${ARK_BASE}/images/generations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${getArkApiKey()}`,
    },
    body: JSON.stringify({
      model: getImageModel(),
      prompt,
      n: 1,
      size: '2560x1440',
      response_format: 'b64_json',
    }),
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Seedream API error ${res.status}: ${errText}`)
  }

  const data = await res.json() as any
  const b64 = data.data?.[0]?.b64_json
  if (!b64) throw new Error('No image data in response')
  return Buffer.from(b64, 'base64').buffer
}

export async function generateSpeech(text: string): Promise<ArrayBuffer> {
  const config = useRuntimeConfig()
  const ttsAppId = (config.ttsAppId as string) || ''
  const ttsToken = (config.ttsAccessToken as string) || ''

  const res = await retryFetch(`${TTS_BASE}/tts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer; ${ttsToken}`,
    },
    body: JSON.stringify({
      app: { appid: ttsAppId, token: ttsToken, cluster: 'volcano_tts' },
      user: { uid: 'default' },
      audio: {
        voice_type: (config.ttsVoiceType as string) || 'zh_male_qingrun',
        encoding: 'mp3',
        rate: 44100,
        speed_ratio: 1.0,
      },
      request: {
        reqid: Math.random().toString(36).slice(2),
        text,
        text_type: 'plain',
        operation: 'query',
      },
    }),
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`TTS API error ${res.status}: ${errText}`)
  }

  const json = await res.json() as any
  if (json.code !== 3000) {
    throw new Error(`TTS API error: ${json.message || 'Unknown error'}`)
  }
  if (!json.data) {
    throw new Error('TTS API returned no audio data')
  }
  // Response wraps audio as base64 in JSON
  return Buffer.from(json.data, 'base64').buffer
}
