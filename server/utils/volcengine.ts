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
你的首要原则是：史实准确性高于戏剧效果。宁可少一点煽情，也不能编造或挪移历史事件。

请使用"人物志·九幕叙事"结构为目标人物设计完整的分幕纲要。

全篇核心钩子类型：${hookType}

九幕结构模板：
1. 定场钩子 — 从史料记载最确凿的事件中，选取最具冲击力的真实瞬间切入。禁止为追求悬念而虚构或挪移事件。该瞬间必须可追溯到具体史籍（如"公元前233年，秦国云阳狱中，李斯使人遗非药"），25秒内制造悬念
2. 前史烙印 — 快速交代童年/青年决定性格的关键事件，解释第一幕伏笔。所有事件必须有明确的时间锚点
3. 第一道分水岭 — 人生第一次重大抉择或变故。必须是史料明确记载的转折点，不得臆造
4. 巅峰时刻（高光面）— 最辉煌的成就，史料与场景并重。成就的时间、地点、内容必须可考
5. 巅峰时刻（阴影面）— 同一时期埋下的隐患、性格缺陷。必须与高光面处于同一历史阶段
6. 命运转折点 — 全篇高潮。必须是史籍中详细记载的关键事件，可用场景还原但不能虚构
7. 终局时刻 — 生命最后阶段，必须有史料支撑的细节。死亡时间、地点、方式必须准确
8. 身后回响 — 死后影响。引用后世真实评价，不做夸大或美化
9. 定场回响 — 呼应第一幕。从个体升维到时代或人性，但必须基于前八幕已陈述的真实事件

风格要求：
- 每幕结尾必须预设一句面向观众的设问钩子
- 每幕指定至少一处需引用的史料或数据来源（必须注明出处，如"《史记·老子韩非列传》"）
- 隔幕标注"临场还原点"——只能还原史料中有据可查的场景
- 纪录片旁白风格的讲述感，沉稳清晰，保持庄重感

史实准确性（出现以下任一错误即为不合格）：
- 禁止将人物的著作、言论放在错误的时间或地点。常见错误：把某人在A时期写的书说成在B时期所写；把在C地发生的事说成在D地
- 禁止"狱中著书"类桥段，除非史料明确记载该著作确实写于狱中。绝大多数历史人物的著作写于正常生活时期，不是在监狱里
- 禁止虚构"他望着窗外""他提起笔"等无史料依据的内心戏和动作描写
- 禁止将不同人物的名言、事迹张冠李戴
- 如果某段生平史料记载简略，coreTopic 应如实写"此时期记载较少，可简要带过"，而非编造内容填充
- 时间线必须自洽：列出九幕后，回头检查每幕之间是否存在时间矛盾

输出严格JSON格式，不要额外文字：
{
  "hookType": "${hookType}",
  "coreHook": "全篇一句话钩子",
  "personName": "${personName}",
  "emotionalCurve": "情绪曲线预设描述",
  "coreImagery": "贯穿全篇的核心意象",
  "totalWordCount": 8000,
  "stylePrompt": "（必须保持空字符串，不填任何内容）",
  "consistentElements": {
    "fixedTitle": "统一称谓",
    "personalityKeywords": ["关键词1", "关键词2"],
    "贯穿Imagery": "与coreImagery相同",
    "bannedWords": ["禁用词1"],
    "narratorPersona": "纪录片旁白——沉稳、清晰、有信息密度，不刻意口语化",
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
  const systemPrompt = `你是一个专业的历史纪录片文案撰写人。你的首要原则是史实准确性高于戏剧效果。

文案风格要求：
- 讲述感强但不做作，像优秀纪录片的旁白——沉稳、清晰、有信息密度
- 不要刻意模仿"朋友聊天"或"说书人"口吻，避免"咱们""你想啊""为什么呢"等刻意的口语套路
- 悬念和钩子必须来自真实的历史事件本身，不得靠虚构或挪移事件来制造戏剧性
- 叙述要有情绪起伏，但情绪必须建立在真实事件之上，通过事实本身打动观众
- 语言简洁有力，避免官腔、学术腔、套话

语言禁忌（出现以下任一表述即为不合格）：
- 禁止"这个疑问，咱们下期再解""下期再聊""敬请期待下期"等跨期/跨集引用——本文是一次性完整视频，不存在"上期""下期"
- 禁止"上期咱们说到""上一期咱们说到""上回说到"等回顾上期的表述
- 禁止"咱们""咱就是说""你想啊""没想到吧""为什么呢"等刻意口语化的表达
- 禁止"咱们下回分解""且听下回分解"等章回体套话

视频画面采用张择端《清明上河图》风格——工笔线描、淡彩设色、散点透视、绢本质感。

史实准确性（以下任一错误即为不合格）：
- 写作任何场景前，先自问三个问题：这件事发生在什么时间？什么地点？什么史料记载了它？三个问题都必须有明确答案
- 人物的著作必须放在正确的生平阶段和时间地点。例如：韩非的《说难》《孤愤》《五蠹》均写于在韩国不得志、多次上书韩王不被采纳的时期（约公元前240-234年），彼时他尚未入秦，更不在狱中。《说难》论述的是游说君主的困难，来源于他目睹韩国朝堂的亲身经历，与秦国监狱毫无关系
- 禁绝一切"在狱中写书""在流放途中著文""在临死前挥毫"等桥段，除非正史明确记载该作品确实写于此时此地。正史中没有记载的，一律按作者正常生活时期处理
- 不得虚构场景细节——"昏暗的烛光""窗外的雨声""他望着牢房的小窗"等描写，如果史料没有记载，就是编造
- 道具、服饰、建筑必须符合人物所处朝代和身份
- 引文必须是真实存在的原文（可做白话转译），不得杜撰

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

  userPrompt += `\n\n请用纪录片口播风格撰写本幕文案。务必严格依据上述史料锚点叙述，不得偏离史实。`

  return await _callDeepSeek(systemPrompt, userPrompt)
}

export async function generateChapter(
  chapter: { title: string; summary: string },
  coveredTopics?: string,
) {
  const systemPrompt = `你是一个专业的历史纪录片文案撰写人。文案风格要求：
- 讲述感强但不做作，像优秀纪录片的旁白——沉稳、清晰、有信息密度
- 不要刻意模仿"朋友聊天"或"说书人"口吻，避免"咱们""你想啊""没想到吧""为什么呢"等刻意的口语套路
- 每段开头用一个钩子或悬念抓住观众
- 叙述要有情绪起伏：铺垫→转折→揭示，像讲故事不是念课本
- 每章结尾留一个悬念或问题，引导观众继续看下一章
- 语言简洁有力，避免官腔、学术腔、套话

语言禁忌（出现以下任一表述即为不合格）：
- 禁止"这个疑问，咱们下期再解""下期再聊""敬请期待下期"等跨期/跨集引用——本文是一次性完整视频
- 禁止"上期咱们说到""上一期咱们说到""上回说到"等回顾上期的表述
- 禁止"咱们""咱就是说""你想啊""没想到吧""为什么呢"等刻意口语化的表达
- 禁止"咱们下回分解""且听下回分解"等章回体套话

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
  userPrompt += `\n\n请用纪录片口播风格撰写本章文案。`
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
  const cleanPrompt = `${prompt}, no text, no letters, no calligraphy, no watermarks, no subtitles`
  const res = await retryFetch(`${ARK_BASE}/images/generations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${getArkApiKey()}`,
    },
    body: JSON.stringify({
      model: getImageModel(),
      prompt: cleanPrompt,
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
