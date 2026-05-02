#!/usr/bin/env python3
"""Generate JianYing draft from script JSON and media assets."""
import argparse
import json
import os
import platform
import re
import shutil
import sys

import pyJianYingDraft as draft
from pyJianYingDraft import IntroType, trange, TextStyle, ClipSettings, KeyframeProperty, TransitionType

# Path to a clean template with 剪映 structural files (no content)
_TEMPLATE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'draft_template')

# Subtitle display settings
_SUB_DURATION_US = 10_000_000  # show each subtitle chunk for ~10 seconds
_SUB_MAX_CHARS = 28            # max characters per subtitle chunk

# Image display: each image corresponds to ~30s of spoken text (matching LLM prompt)
_IMG_PERIOD_US = 30_000_000


def _split_text_into_chunks(text):
    """Split text into subtitle-sized chunks at sentence boundaries."""
    if not text.strip():
        return ['']

    # Split by sentence-ending punctuation, keeping the delimiter
    sentences = re.split(r'(?<=[。！？；\n])', text)
    sentences = [s.strip() for s in sentences if s.strip()]
    if not sentences:
        return [text.strip()]

    chunks = []
    current = ''
    for sent in sentences:
        if len(current) + len(sent) <= _SUB_MAX_CHARS:
            current += sent
        else:
            if current:
                chunks.append(current)
            # If a single sentence exceeds max, split it by comma
            if len(sent) > _SUB_MAX_CHARS:
                parts = re.split(r'(?<=[，,])', sent)
                current = ''
                for p in parts:
                    if len(current) + len(p) <= _SUB_MAX_CHARS:
                        current += p
                    else:
                        if current:
                            chunks.append(current)
                        current = p
                if current:
                    sent = current
                    current = ''
                else:
                    current = ''
            else:
                current = sent
    if current:
        chunks.append(current)
    return chunks if chunks else [text.strip()]


def build_draft_content(script_data, images_dir, audio_dir, draft_path):
    """Build draft content and return the ScriptFile object."""
    segments = script_data.get('segments', [])
    if not segments:
        return None, 'No segments in script'

    # Create draft via DraftFolder API for proper metadata
    output_parent = os.path.dirname(os.path.abspath(draft_path))
    draft_name = os.path.basename(draft_path)
    os.makedirs(output_parent, exist_ok=True)

    try:
        draft_folder = draft.DraftFolder(output_parent)
        script = draft_folder.create_draft(draft_name, 1920, 1080, fps=30, allow_replace=True)
    except Exception as e:
        return None, f'Failed to create draft: {e}'

    resources_dir = os.path.join(draft_path, 'Resources')
    os.makedirs(resources_dir, exist_ok=True)

    # Build tracks
    script.add_track(draft.TrackType.video, track_name='images')
    script.add_track(draft.TrackType.audio, track_name='voice')
    script.add_track(draft.TrackType.text, track_name='subtitles')

    current_time_us = 0

    for seg in segments:
        audio_path = seg.get('audioPath', '')
        seg_duration_us = int(seg.get('audioDuration', 10) * 1_000_000)

        # Audio
        if audio_path:
            audio_file = os.path.join(audio_dir, os.path.basename(audio_path))
        else:
            audio_file = ''
        if audio_file and os.path.exists(audio_file):
            audio_basename = os.path.basename(audio_file)
            dst_audio = os.path.join(resources_dir, audio_basename)
            shutil.copy2(audio_file, dst_audio)
            audio_material = draft.AudioMaterial(dst_audio)
            script.add_material(audio_material)
            if audio_material.duration:
                seg_duration_us = audio_material.duration
            script.add_segment(draft.AudioSegment(
                audio_material, trange(current_time_us, seg_duration_us), volume=0.8,
            ), track_name='voice')

        # Images: each image corresponds to ~30s of text (matching prompt "按30秒口播配一张")
        # Play each image once in order, no cycling. Last image extends to fill remaining time.
        image_paths = seg.get('imagePaths', []) or []
        if not image_paths:
            single_path = seg.get('imagePath', '')
            if single_path:
                image_paths = [single_path]

        num_images = len(image_paths)
        if num_images > 0:
            seg_img_start = current_time_us
            prev_img_seg = None

            for img_idx, img_path in enumerate(image_paths):
                remaining = (current_time_us + seg_duration_us) - seg_img_start
                if remaining <= 0:
                    break

                # Last image gets all remaining time (can be much longer than _IMG_PERIOD_US)
                if img_idx == num_images - 1:
                    this_img_dur = remaining
                else:
                    this_img_dur = min(_IMG_PERIOD_US, remaining)

                if this_img_dur <= 0:
                    break

                img_rel_path = os.path.basename(img_path)
                src_img = os.path.join(images_dir, img_rel_path)

                if os.path.exists(src_img):
                    img_basename = os.path.basename(src_img)
                    dst_img = os.path.join(resources_dir, img_basename)
                    shutil.copy2(src_img, dst_img)
                    # Use relative path so 剪映 can resolve on any machine
                    img_material = draft.VideoMaterial(dst_img)
                    script.add_material(img_material)
                    img_seg = draft.VideoSegment(img_material, trange(seg_img_start, this_img_dur))

                    # Gentle fade-in animation
                    img_seg.add_animation(IntroType.渐显)

                    # Ken Burns: slow zoom
                    zoom_end = 1.08 if this_img_dur < 15_000_000 else 1.12
                    img_seg.add_keyframe(KeyframeProperty.uniform_scale, 0, 1.0)
                    img_seg.add_keyframe(KeyframeProperty.uniform_scale, this_img_dur, zoom_end)

                    # Add dissolve transition from previous image
                    if prev_img_seg is not None:
                        prev_img_seg.add_transition(TransitionType.叠化)
                        if prev_img_seg.transition not in script.materials:
                            script.materials.transitions.append(prev_img_seg.transition)

                    script.add_segment(img_seg, track_name='images')
                    prev_img_seg = img_seg

                seg_img_start += this_img_dur

        # Subtitles: split into chunks distributed across segment duration
        content = seg.get('content', '').strip()
        if content:
            sub_chunks = _split_text_into_chunks(content)
            chunk_duration = min(_SUB_DURATION_US, seg_duration_us // max(len(sub_chunks), 1))

            for i, chunk in enumerate(sub_chunks):
                if not chunk.strip():
                    continue
                chunk_start = current_time_us + i * chunk_duration
                # Last chunk extends to end of segment
                if i == len(sub_chunks) - 1:
                    chunk_dur = current_time_us + seg_duration_us - chunk_start
                else:
                    chunk_dur = chunk_duration
                if chunk_dur <= 0:
                    break

                script.add_segment(draft.TextSegment(
                    chunk, trange(chunk_start, chunk_dur),
                    style=TextStyle(
                        size=2.8,
                        color=(1.0, 1.0, 1.0),
                        align=1,
                        auto_wrapping=True,
                        max_line_width=0.7,
                    ),
                    clip_settings=ClipSettings(transform_y=-0.8),
                ), track_name='subtitles')

        current_time_us += seg_duration_us

    # Fix platform fields for macOS
    os_name = 'macos' if sys.platform == 'darwin' else 'windows'
    script.content['platform']['os'] = os_name
    script.content['last_modified_platform']['os'] = os_name
    script.content['last_modified_platform']['arch'] = platform.machine()

    return script, None


def _fix_media_paths(json_path, draft_dir):
    """Replace absolute paths under draft_dir with relative paths."""
    if not os.path.exists(json_path):
        return
    draft_dir = os.path.abspath(draft_dir) + os.sep
    with open(json_path, 'r', encoding='utf-8') as f:
        text = f.read()
    # Replace all occurrences of the absolute draft dir prefix
    text = text.replace(draft_dir, '')
    with open(json_path, 'w', encoding='utf-8') as f:
        f.write(text)


def _fix_draft_root(draft_dir):
    """Set draft_root_path in draft_meta_info.json so 剪映 resolves relative media paths."""
    meta_path = os.path.join(draft_dir, 'draft_meta_info.json')
    if not os.path.exists(meta_path):
        return
    draft_dir = os.path.abspath(draft_dir)
    with open(meta_path, 'r', encoding='utf-8') as f:
        meta = json.load(f)
    meta['draft_root_path'] = draft_dir
    meta['draft_fold_path'] = draft_dir
    with open(meta_path, 'w', encoding='utf-8') as f:
        json.dump(meta, f, indent='\t', ensure_ascii=False)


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

    draft_path = os.path.abspath(args.output)

    script, error = build_draft_content(script_data, args.images, args.audio, draft_path)
    if error:
        print(json.dumps({'success': False, 'error': error}))
        sys.exit(1)

    # Save draft_content.json (Windows) via DraftFolder's save()
    script.save()

    # Also save draft_info.json (macOS 剪映 reads this file)
    draft_info_path = os.path.join(draft_path, 'draft_info.json')
    script.dump(draft_info_path)

    # Post-process: replace absolute paths with relative paths so 剪映 can
    # resolve media files regardless of machine or directory location
    _fix_media_paths(draft_info_path, draft_path)
    draft_content_path = os.path.join(draft_path, 'draft_content.json')
    if os.path.exists(draft_content_path):
        _fix_media_paths(draft_content_path, draft_path)

    # Set draft_root_path so 剪映 knows where to resolve relative paths from
    _fix_draft_root(draft_path)

    # Remove stale backup that might confuse 剪映
    bak_path = os.path.join(draft_path, 'draft_info.json.bak')
    if os.path.exists(bak_path):
        os.remove(bak_path)

    # Copy structural files from template if available
    if os.path.isdir(_TEMPLATE_DIR):
        _copy_structural_files(_TEMPLATE_DIR, draft_path)

    print(json.dumps({'success': True, 'draftPath': draft_path}))
    sys.exit(0)


def _copy_structural_files(template_dir, draft_path):
    """Copy structural files from a 剪映 template that are not content files."""
    skip_names = {'draft_info.json', 'draft_info.json.bak', 'draft_content.json',
                  'draft_meta_info.json', 'Resources', '.backup'}
    for name in os.listdir(template_dir):
        if name in skip_names or name.startswith('.'):
            continue
        src = os.path.join(template_dir, name)
        dst = os.path.join(draft_path, name)
        if os.path.isdir(src):
            if not os.path.exists(dst):
                shutil.copytree(src, dst)
        else:
            if not os.path.exists(dst):
                shutil.copy2(src, dst)


if __name__ == '__main__':
    main()
