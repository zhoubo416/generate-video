#!/usr/bin/env python3
"""Generate JianYing draft from script JSON and media assets."""
import argparse
import json
import os
import sys

import pyJianYingDraft as draft
from pyJianYingDraft import Intro_type, trange, Text_style, Font_type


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

    # Create draft: 1920x1080
    script = draft.Script_file(1920, 1080)

    # Add tracks
    script.add_track(draft.Track_type.video, track_name='images')
    script.add_track(draft.Track_type.audio, track_name='voice')
    script.add_track(draft.Track_type.text, track_name='subtitles')

    current_time_us = 0  # microseconds

    for seg in segments:
        audio_file = os.path.join(args.audio, os.path.basename(seg.get('audioPath', '')))
        image_file = os.path.join(args.images, os.path.basename(seg.get('imagePath', '')))

        duration_us = int(seg.get('audioDuration', 10) * 1_000_000)  # seconds -> us

        # Image segment
        if os.path.exists(image_file):
            img_material = draft.Video_material(image_file)
            script.add_material(img_material)

            img_seg = draft.Video_segment(
                img_material,
                trange(current_time_us, duration_us),
                source_timerange=trange(0, duration_us),
            )
            img_seg.add_animation(Intro_type.渐入)
            script.add_segment(img_seg, track_name='images')

        # Audio segment
        if os.path.exists(audio_file):
            audio_material = draft.Audio_material(audio_file)
            script.add_material(audio_material)

            audio_seg = draft.Audio_segment(
                audio_material,
                trange(current_time_us, duration_us),
                volume=0.8,
            )
            script.add_segment(audio_seg, track_name='voice')

        # Subtitle segment
        content = seg.get('content', '')
        text_seg = draft.Text_segment(
            content,
            trange(current_time_us, duration_us),
            style=Text_style(
                size=4.0,
                color=(1.0, 1.0, 1.0),
                align=1,  # center
                auto_wrapping=True,
                max_line_width=0.85,
            ),
        )
        script.add_segment(text_seg, track_name='subtitles')

        current_time_us += duration_us

    # Save draft
    os.makedirs(args.output, exist_ok=True)
    draft_path = os.path.join(args.output, 'draft_content.json')
    script.dump(draft_path)

    print(json.dumps({'success': True, 'draftPath': args.output}))
    sys.exit(0)


if __name__ == '__main__':
    main()
