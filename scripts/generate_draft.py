#!/usr/bin/env python3
"""Generate JianYing draft from script JSON and media assets."""
import argparse
import json
import os
import shutil
import sys

import pyJianYingDraft as draft
from pyJianYingDraft import IntroType, trange, TextStyle


def main():
    parser = argparse.ArgumentParser(description='Generate JianYing draft')
    parser.add_argument('--script', required=True, help='Path to script.json')
    parser.add_argument('--images', required=True, help='Path to images directory')
    parser.add_argument('--audio', required=True, help='Path to audio directory')
    parser.add_argument('--output', required=True, help='Output draft name in 剪映')
    parser.add_argument('--draft-dir', required=True,
                        help='剪映 drafts directory, e.g. ~/Movies/JianyingPro/User Data/Projects/com.liveditor.draft')
    parser.add_argument('--template', default=None,
                        help='Template draft name in 剪映 (defaults to first available)')
    args = parser.parse_args()

    draft_dir = os.path.expanduser(args.draft_dir)
    if not os.path.isdir(draft_dir):
        print(json.dumps({'success': False,
                          'error': f'Draft directory not found: {draft_dir}'}))
        sys.exit(1)

    # Find template draft
    template_name = args.template
    if not template_name:
        for name in os.listdir(draft_dir):
            p = os.path.join(draft_dir, name)
            if os.path.isdir(p) and not name.startswith('.'):
                template_name = name
                break
    if not template_name:
        print(json.dumps({'success': False,
                          'error': 'No template draft found. Create one in 剪映 first.'}))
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

    # Duplicate template as new draft
    folder = draft.DraftFolder(draft_dir)
    try:
        new_script = folder.duplicate_as_template(template_name, args.output, allow_replace=True)
    except Exception as e:
        print(json.dumps({'success': False, 'error': f'Failed to create draft: {e}'}))
        sys.exit(1)

    # Get output draft path for materials
    output_draft_dir = os.path.join(draft_dir, args.output)
    materials_dir = os.path.join(output_draft_dir, 'Resources')

    # Re-read script to build content fresh
    new_script = draft.ScriptFile(1920, 1080, 30, True)

    # Add tracks
    new_script.add_track(draft.TrackType.video, track_name='images')
    new_script.add_track(draft.TrackType.audio, track_name='voice')
    new_script.add_track(draft.TrackType.text, track_name='subtitles')

    current_time_us = 0  # microseconds

    for seg in segments:
        audio_file = os.path.join(args.audio, os.path.basename(seg.get('audioPath', '')))
        image_file = os.path.join(args.images, os.path.basename(seg.get('imagePath', '')))

        seg_duration_us = int(seg.get('audioDuration', 10) * 1_000_000)

        # Copy audio to draft
        audio_material = None
        if os.path.exists(audio_file):
            # Copy to draft materials
            os.makedirs(os.path.join(output_draft_dir, 'Resources'), exist_ok=True)
            dst_audio = os.path.join(output_draft_dir, 'Resources', os.path.basename(audio_file))
            if not os.path.exists(dst_audio):
                shutil.copy2(audio_file, dst_audio)

            audio_material = draft.AudioMaterial(dst_audio)
            new_script.add_material(audio_material)
            if audio_material.duration:
                seg_duration_us = audio_material.duration

            audio_seg = draft.AudioSegment(
                audio_material,
                trange(current_time_us, seg_duration_us),
                volume=0.8,
            )
            new_script.add_segment(audio_seg, track_name='voice')

        # Copy image to draft and create segment
        if os.path.exists(image_file):
            os.makedirs(os.path.join(output_draft_dir, 'Resources'), exist_ok=True)
            dst_img = os.path.join(output_draft_dir, 'Resources', os.path.basename(image_file))
            if not os.path.exists(dst_img):
                shutil.copy2(image_file, dst_img)

            img_material = draft.VideoMaterial(dst_img)
            new_script.add_material(img_material)

            img_seg = draft.VideoSegment(
                img_material,
                trange(current_time_us, seg_duration_us),
            )
            img_seg.add_animation(IntroType.向上滑动)
            new_script.add_segment(img_seg, track_name='images')

        # Subtitle segment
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
        new_script.add_segment(text_seg, track_name='subtitles')

        current_time_us += seg_duration_us

    # Save draft_content.json
    draft_path = os.path.join(output_draft_dir, 'draft_content.json')
    new_script.dump(draft_path)

    print(json.dumps({'success': True, 'draftPath': output_draft_dir}))
    sys.exit(0)


if __name__ == '__main__':
    main()
