// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  devtools: { enabled: true },
  modules: ['@pinia/nuxt', '@nuxtjs/tailwindcss'],
  runtimeConfig: {
    arkApiKey: process.env.ARK_API_KEY || '',
    arkImageModel: process.env.ARK_IMAGE_MODEL || 'doubao-seedream-4-5-251128',
    deepseekApiKey: process.env.DEEPSEEK_API_KEY || '',
    deepseekModel: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
    ttsAppId: process.env.TTS_APP_ID || '',
    ttsAccessToken: process.env.TTS_ACCESS_TOKEN || '',
    ttsVoiceType: process.env.TTS_VOICE_TYPE || 'zh_male_qingrun',
    jianyingDraftDir: process.env.JIANYING_DRAFT_DIR || '',
  },
})
