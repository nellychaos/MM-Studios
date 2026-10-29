#!/bin/sh
# v5 (2026-10-29): gentle presence on strike takes, +1.8 dB around 3.2 kHz, peak kept where it was. Run once from repo root.
for f in smash/assets/audio/hit_flat_*.m4a smash/assets/audio/hit_drive_*.m4a smash/assets/audio/hit_serve_*.m4a smash/assets/audio/hit_volley_*.m4a smash/assets/audio/hit_smash_*.m4a smash/assets/audio/hit_slice_*.m4a sixes/prototype/assets/audio/bat_willow_*.m4a sixes/prototype/assets/audio/bat_block_*.m4a; do
  pk=$(ffmpeg -i "$f" -af astats -f null - 2>&1 | grep -m1 'Peak level' | awk '{print $NF}')
  br=$(ffprobe -v 0 -select_streams a -show_entries stream=bit_rate -of csv=p=0 "$f")
  ffmpeg -v 0 -y -i "$f" -af "equalizer=f=3200:t=o:w=1.2:g=1.8" -f wav /tmp/pr.wav
  np=$(ffmpeg -i /tmp/pr.wav -af astats -f null - 2>&1 | grep -m1 'Peak level' | awk '{print $NF}')
  ffmpeg -v 0 -y -i /tmp/pr.wav -af "volume=$(awk "BEGIN{print $pk - ($np)}")dB" -c:a aac -b:a ${br:-96000} -movflags +faststart "$f"
done
