import { getProject, saveScript, saveOutline } from '~~/server/utils/projectStore'
import { generateNineActOutline, generateActContent } from '~~/server/utils/volcengine'
import type { ProjectScript } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const project = await getProject(id)
  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  }

  try {
    // Step 1: Generate nine-act outline
    const outline = await generateNineActOutline(project.name, project.supplementary, 'unknown')
    await saveOutline(id, outline)
    const acts = outline.acts || []

    // Step 2: Generate content + imagePrompts for each act
    const allSegments: any[] = []
    let segIndex = 0
    let previousActEnding: string | undefined

    for (let ai = 0; ai < acts.length; ai++) {
      try {
        const act = acts[ai]
        const actResult = await generateActContent(act, outline, previousActEnding)
        const newSegs = (actResult.segments || []).filter((s: any) => (s.content || '').trim())
        for (const seg of newSegs) {
          allSegments.push({
            index: segIndex++,
            title: seg.title || '',
            content: seg.content || '',
            charCount: (seg.content || '').length,
            imagePrompts: Array.isArray(seg.imagePrompts) ? seg.imagePrompts : [],
            imagePaths: [] as string[],
            audioPath: '',
            audioDuration: 0,
          })
        }
        // Track the ending of this act for continuity
        const lastContent = newSegs.length > 0 ? newSegs[newSegs.length - 1].content : ''
        previousActEnding = lastContent ? lastContent.slice(-200) : undefined
      } catch (actErr: any) {
        console.error(`Act ${ai} generation failed:`, actErr.message)
      }
    }

    // Add intro segment at the beginning
    const personName = outline.personName || project.name
    const introText = (project.intro || '').replace(/\{name\}/g, personName) || `大家好，这里是云深不知史，今天我们来讲述${personName}`
    const introSeg = {
      index: 0,
      title: '开场',
      content: introText,
      charCount: 0,
      imagePrompts: ['Ancient Chinese scroll painting opening scene, misty mountains at dawn, golden sunlight breaking through clouds, traditional gongbi style, silk scroll texture, elegant calligraphy atmosphere, warm and inviting mood with light particles'],
      imagePaths: [] as string[],
      audioPath: '',
      audioDuration: 0,
    }
    introSeg.charCount = introSeg.content.length

    // Add outro segment at the end
    const outroText = project.outro || '今天的视频就到这里，欢迎点赞收藏我们下次再见'
    const outroSeg = {
      index: 0,
      title: '结尾',
      content: outroText,
      charCount: 0,
      imagePrompts: ['Ancient Chinese scroll painting closing scene, sunset over serene mountains, ink wash clouds, calligraphy brush resting on an inkstone, traditional gongbi style, silk scroll texture, peaceful and elegant farewell atmosphere'],
      imagePaths: [] as string[],
      audioPath: '',
      audioDuration: 0,
    }
    outroSeg.charCount = outroSeg.content.length

    // Insert intro at front, outro at back, re-index
    allSegments.unshift(introSeg)
    allSegments.push(outroSeg)
    allSegments.forEach((s, i) => { s.index = i })

    const script: ProjectScript = {
      personName,
      stylePrompt: outline.stylePrompt || '',
      segments: allSegments,
    }

    await saveScript(id, script)
    return { success: true, data: script }
  } catch (err: any) {
    throw createError({ statusCode: 500, statusMessage: err.message || 'Script generation failed' })
  }
})
