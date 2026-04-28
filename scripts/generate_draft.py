#!/usr/bin/env python3
"""Generate JianYing draft from script JSON and media assets."""
import argparse
import json
import os
import shutil
import sys

import pyJianYingDraft as draft
from pyJianYingDraft import IntroType, trange, TextStyle


TEMPLATE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'draft_template')


def main():
    parser = argparse.ArgumentParser(description='Generate JianYing draft')
    parser.add_argument('--script', required=True, help='Path to script.json')
    parser.add_argument('--images', required=True, help='Path to images directory')
    parser.add_argument('--audio', required=True, help='Path to audio directory')
    parser.add_argument('--output', required=True, help='Path to output draft directory')
    args = parser.parse_args()

    if not os.path.isdir(TEMPLATE_DIR):
        print(json.dumps({'success': False,
                          'error': f'Template directory not found: {TEMPLATE_DIR}. '
                                   'Copy metadata files from a 剪映 draft folder first.'}))
        sys.exit(1)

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

    # Create output directory from template
    if os.path.exists(args.output):
        shutil.rmtree(args.output)
    shutil.copytree(TEMPLATE_DIR, args.output)

    # Ensure Resources directory exists
    resources_dir = os.path.join(args.output, 'Resources')
    os.makedirs(resources_dir, exist_ok=True)

    # Build draft content
    script = draft.ScriptFile(1920, 1080, 30, True)

    script.add_track(draft.TrackType.video, track_name='images')
    script.add_track(draft.TrackType.audio, track_name='voice')
    script.add_track(draft.TrackType.text, track_name='subtitles')

    current_time_us = 0

    for seg in segments:
        audio_file = os.path.join(args.audio, os.path.basename(seg.get('audioPath', '')))
        image_file = os.path.join(args.images, os.path.basename(seg.get('imagePath', '')))

        seg_duration_us = int(seg.get('audioDuration', 10) * 1_000_000)

        # Copy and add audio
        audio_material = None
        if os.path.exists(audio_file):
            dst_audio = os.path.join(resources_dir, os.path.basename(audio_file))
            shutil.copy2(audio_file, dst_audio)

            audio_material = draft.AudioMaterial(dst_audio)
            script.add_material(audio_material)
            if audio_material.duration:
                seg_duration_us = audio_material.duration

            audio_seg = draft.AudioSegment(
                audio_material,
                trange(current_time_us, seg_duration_us),
                volume=0.8,
            )
            script.add_segment(audio_seg, track_name='voice')

        # Copy and add image
        if os.path.exists(image_file):
            dst_img = os.path.join(resources_dir, os.path.basename(image_file))
            shutil.copy2(image_file, dst_img)

            img_material = draft.VideoMaterial(dst_img)
            script.add_material(img_material)

            img_seg = draft.VideoSegment(
                img_material,
                trange(current_time_us, seg_duration_us),
            )
            img_seg.add_animation(IntroType.向上滑动)
            script.add_segment(img_seg, track_name='images')

        # Subtitle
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

    # Save draft_content.json
    draft_path = os.path.join(args.output, 'draft_content.json')
    script.dump(draft_path)

    print(json.dumps({'success': True, 'draftPath': args.output}))
    sys.exit(0)


if __name__ == '__main__':
    main()
