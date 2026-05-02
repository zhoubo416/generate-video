import { getProject, saveScript, getOutline } from '~~/server/utils/projectStore'
import { generateActContent, generateChapter, generateNineActOutline } from '~~/server/utils/volcengine'
import type { ProjectScript } from '~~/server/utils/projectStore'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const project = await getProject(id)
  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' })
  }

  const outline = await getOutline(id)

  try {
    const allSegments: any[] = []
    let segIndex = 0

    if (outline && outline.acts && outline.acts.length > 0) {
      // Nine-act generation path
      let previousEnding: string | undefined

      for (const act of outline.acts) {
        try {
          const result = await generateActContent(act, outline, previousEnding)
          const newSegs = (result.segments || []).filter((s: any) => (s.content || '').trim())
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
          // Save last segment content for continuity in next act
          if (newSegs.length > 0) {
            const lastSeg = newSegs[newSegs.length - 1]
            previousEnding = `${act.title} 结尾：${(lastSeg.content || '').slice(-200)}`
          }
        } catch (actErr: any) {
          console.error(`Act ${act.index} generation failed:`, actErr.message)
          // Continue with remaining acts; partial results preserved
        }
      }
    } else {
      // Legacy fallback: safety net for projects without outline.json
      // Generates a simple outline on the fly, then chapters
      const simpleOutline = await generateNineActOutline(project.name, project.supplementary, '撕裂型')
      const chapters = (simpleOutline.acts || []).map((a: any) => ({
        title: a.title,
        summary: a.coreTopic,
      }))

      const coveredList: string[] = []

      for (let ci = 0; ci < chapters.length; ci++) {
        try {
          const coveredTopics = coveredList.length > 0
            ? coveredList.map((c, i) => `${i + 1}. ${c}`).join('；')
            : undefined
          const chapterResult = await generateChapter(chapters[ci], coveredTopics)
          const newSegs = (chapterResult.segments || []).filter((s: any) => (s.content || '').trim())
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
          coveredList.push(`${chapters[ci].title}：${chapters[ci].summary}`)
        } catch (chapErr: any) {
          console.error(`Chapter ${ci} generation failed:`, chapErr.message)
        }
      }
    }

    // Add intro segment at the beginning
    const personName = outline?.personName || project.name
    const introText = (project.intro || '').replace(/\{name\}/g, personName) || `大家好，这里是云深不知史，今天我们来讲述${personName}`
    const introDefaultPrompt = outline?.stylePrompt
      ? [`Ancient Chinese scroll painting opening scene, ${outline.stylePrompt}, misty mountains at dawn, golden sunlight`]
      : ['Ancient Chinese scroll painting opening scene, misty mountains at dawn, golden sunlight breaking through clouds, traditional gongbi style, silk scroll texture']
    const introSeg = {
      index: 0,
      title: '开场',
      content: introText,
      charCount: 0,
      imagePrompts: introDefaultPrompt,
      imagePaths: [] as string[],
      audioPath: '',
      audioDuration: 0,
    }
    introSeg.charCount = introSeg.content.length

    // Add outro segment at the end
    const outroText = project.outro || '今天的视频就到这里，欢迎点赞收藏我们下次再见'
    const outroDefaultPrompt = outline?.stylePrompt
      ? [`Ancient Chinese scroll painting closing scene, ${outline.stylePrompt}, sunset over serene mountains, ink wash clouds`]
      : ['Ancient Chinese scroll painting closing scene, sunset over serene mountains, ink wash clouds, calligraphy brush resting on an inkstone, traditional gongbi style']
    const outroSeg = {
      index: 0,
      title: '结尾',
      content: outroText,
      charCount: 0,
      imagePrompts: outroDefaultPrompt,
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
      stylePrompt: outline?.stylePrompt || '',
      segments: allSegments,
    }

    await saveScript(id, script)
    return { success: true, data: script }
  } catch (err: any) {
    throw createError({ statusCode: 500, statusMessage: err.message || 'Script generation failed' })
  }
})
