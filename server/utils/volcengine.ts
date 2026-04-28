const ARK_BASE = 'https://ark.cn-beijing.volces.com/api/v3'
const TTS_BASE = 'https://openspeech.bytedance.com/api/v1'
const DEEPSEEK_BASE = 'https://api.deepseek.com/v1'

interface RetryConfig { maxRetries: number; baseDelayMs: number }
const defaultRetry: RetryConfig = { maxRetries: 3, baseDelayMs: 2000 }

async function retryFetch(url: string, options: RequestInit, retry = defaultRetry): Promise<Response> {
  let lastError: Error | null = null
  for (let i = 0; i <= retry.maxRetries; i++) {
    try {
      return await fetch(url, options)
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

export async function generateScript(personName: string, supplementary: string) {
  const systemPrompt = `你是一个专业的纪录片文案撰写人。为人物撰写2分钟介绍视频文案。
将内容分为1-2个段落，每段1-2分钟。每段包含标题、正文和配图描述。
严格输出JSON，不要额外文字。

JSON格式：
{
  "personName": "人名",
  "segments": [
    { "title": "段落标题", "content": "段落正文...", "imagePrompt": "AI图片生成的英文prompt" }
  ]
}`

  const userPrompt = `请生成关于 ${personName} 的介绍视频文案。${supplementary ? `补充要求：${supplementary}` : ''}`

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
