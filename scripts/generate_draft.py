#!/usr/bin/env python3
"""Generate JianYing draft from script JSON and media assets."""
import argparse
import json
import os
import shutil
import sys

import pyJianYingDraft as draft
from pyJianYingDraft import IntroType, trange, TextStyle, FontType


def main():
    parser = argparse.ArgumentParser(description='Generate JianYing draft')
    parser.add_argument('--script', required=True, help='Path to script.json')
    parser.add_argument('--images', required=True, help='Path to images directory')
    parser.add_argument('--audio', required=True, help='Path to audio directory')
    parser.add_argument('--output', required=True, help='Path to output draft directory')
    args = parser.parse_args()

    try:
        with open(args.script, 'r', encoding='utf-8') as f:
            script_data = json.load(f)
    except Exception as e:
        print(json.dumps({'success': False, 'error': f'Failed to read script.json: {e}'}))
        sys.exit(1)

    segments = script_data.get('segments', [])
    if not segments:
        print(json.dumps({'success': False, 'error': 'No segments in script'}))
        sys.exit(1)

    # Create draft: 1920x1080, 30fps
    script = draft.ScriptFile(1920, 1080, 30, True)

    # Add tracks
    script.add_track(draft.TrackType.video, track_name='images')
    script.add_track(draft.TrackType.audio, track_name='voice')
    script.add_track(draft.TrackType.text, track_name='subtitles')

    current_time_us = 0  # microseconds

    for seg in segments:
        audio_file = os.path.join(args.audio, os.path.basename(seg.get('audioPath', '')))
        image_file = os.path.join(args.images, os.path.basename(seg.get('imagePath', '')))

        # Determine segment duration from actual audio file length, fall back to estimate
        seg_duration_us = int(seg.get('audioDuration', 10) * 1_000_000)
        audio_material = None

        if os.path.exists(audio_file):
            audio_material = draft.AudioMaterial(audio_file)
            script.add_material(audio_material)
            if audio_material.duration:
                seg_duration_us = audio_material.duration

            audio_seg = draft.AudioSegment(
                audio_material,
                trange(current_time_us, seg_duration_us),
                volume=0.8,
            )
            script.add_segment(audio_seg, track_name='voice')

        # Image segment
        if os.path.exists(image_file):
            img_material = draft.VideoMaterial(image_file)
            script.add_material(img_material)

            img_seg = draft.VideoSegment(
                img_material,
                trange(current_time_us, seg_duration_us),
            )
            img_seg.add_animation(IntroType.向上滑动)
            script.add_segment(img_seg, track_name='images')

        # Subtitle segment (duration matches audio)
        content = seg.get('content', '')
        text_seg = draft.TextSegment(
            content,
            trange(current_time_us, seg_duration_us),
            style=TextStyle(
                size=4.0,
                color=(1.0, 1.0, 1.0),
                align=1,
                auto_wrapping=True,
                max_line_width=0.85,
            ),
        )
        script.add_segment(text_seg, track_name='subtitles')

        current_time_us += seg_duration_us

    # Save draft
    os.makedirs(args.output, exist_ok=True)
    draft_path = os.path.join(args.output, 'draft_content.json')
    script.dump(draft_path)

    # Copy materials and fix paths to use relative filenames for 剪映 compatibility
    materials_dir = os.path.join(args.output, 'materials')
    os.makedirs(materials_dir, exist_ok=True)

    with open(draft_path, 'r+', encoding='utf-8') as f:
        content = json.load(f)

        # Copy videos and fix paths
        for v in content.get('materials', {}).get('videos', []):
            src = v.get('path', '')
            if os.path.exists(src):
                dst_name = os.path.basename(src)
                shutil.copy2(src, os.path.join(materials_dir, dst_name))
                v['path'] = dst_name

        # Copy audios and fix paths
        for a in content.get('materials', {}).get('audios', []):
            src = a.get('path', '')
            if os.path.exists(src):
                dst_name = os.path.basename(src)
                shutil.copy2(src, os.path.join(materials_dir, dst_name))
                a['path'] = dst_name

        f.seek(0)
        json.dump(content, f, ensure_ascii=False, indent=2)
        f.truncate()

    print(json.dumps({'success': True, 'draftPath': args.output}))
    sys.exit(0)


if __name__ == '__main__':
    main()
