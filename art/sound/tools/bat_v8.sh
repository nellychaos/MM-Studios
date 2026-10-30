#!/usr/bin/env bash
# v8 Sixes bat takes. Sources (CC0 only): Freesound 141249 "Cricket (Sport)" by OroborosNZ (nets session)
# and 594342 by GH0STY_XD (willow bat and leather ball). Uses the HQ previews in $FS (default /tmp/fs).
# Minimal processing: trim, fades, gentle EQ, static gain to a -4.5 dBFS peak. No compression or limiting.
set -e; FS=${FS:-/tmp/fs}; OUT=${OUT:-sixes/prototype/assets/audio}; T=$(mktemp -d)
S=$FS/141249_2051721.mp3; G=$FS/594342.mp3
EQ="highshelf=f=3000:g=2.5,equalizer=f=300:t=o:w=1:g=-1.5"
norm(){ pk=$(ffmpeg -hide_banner -i $1 -af astats -f null - 2>&1 | grep "Peak level dB" | tail -1 | awk '{print $NF}'); ffmpeg -v error -y -i $1 -af volume=$(awk "BEGIN{print -4.5-($pk)}")dB $2; }
cut(){ ffmpeg -v error -y -ss $3 -t $4 -i $2 -af "$5" -ar 44100 -ac 2 $T/r.wav; norm $T/r.wav $T/$1.wav; }
fx(){ ffmpeg -v error -y -i $T/$2.wav -af "$3" -ar 44100 $T/r.wav; norm $T/r.wav $T/$1.wav; }
cut m0 $S 24.915 0.2 "afftdn=nr=10:nf=-50,$EQ,afade=t=in:d=0.003,afade=t=out:st=0.09:d=0.11"
cut m1 $S 31.06 0.33 "$EQ,afade=t=out:st=0.23:d=0.1"
fx m2 m1 "asetrate=44100*1.04,aresample=44100,highshelf=f=4000:g=1"
fx m3 m1 "asetrate=44100*0.96,aresample=44100,highshelf=f=4000:g=-1"
cut t0 $S 10.31 0.6 "$EQ,afade=t=out:st=0.5:d=0.1"
fx t1 t0 "lowpass=f=3500,afade=t=out:st=0.15:d=0.15,atrim=0:0.3,asetrate=44100*0.97,aresample=44100"
cut b0 $S 31.415 0.16 "afftdn=nr=10:nf=-50,$EQ,afade=t=in:d=0.003,afade=t=out:st=0.07:d=0.09"
cut b1 $G 2.015 0.3 "$EQ,afade=t=out:st=0.2:d=0.1"
cut b2 $G 5.015 0.3 "$EQ,afade=t=out:st=0.2:d=0.1"
fx b3 b1 "asetrate=44100*1.04,aresample=44100"
fx b4 b2 "asetrate=44100*0.96,aresample=44100"
# edges and nicks from the middles: pitch up, no bass thud, short, crack kept
fx et0 m1 "asetrate=44100*1.08,aresample=44100,highpass=f=600,equalizer=f=300:t=o:w=1:g=-3,atrim=0:0.12,afade=t=out:st=0.05:d=0.07"
fx et1 m0 "asetrate=44100*1.09,aresample=44100,highpass=f=600,equalizer=f=300:t=o:w=1:g=-3,atrim=0:0.12,afade=t=out:st=0.05:d=0.07"
fx en0 m1 "asetrate=44100*1.14,aresample=44100,highpass=f=800,equalizer=f=300:t=o:w=1:g=-6,atrim=0:0.085,afade=t=out:st=0.03:d=0.055"
fx en1 m2 "asetrate=44100*1.12,aresample=44100,highpass=f=800,equalizer=f=300:t=o:w=1:g=-6,atrim=0:0.09,afade=t=out:st=0.03:d=0.06"
enc(){ ffmpeg -v error -y -i $T/$1.wav -ac 1 -ar 48000 -c:a aac -b:a 96k $OUT/$2.m4a; cp $T/$1.wav ${WAVS:-$T}/$2.wav 2>/dev/null || true; }
for i in 0 1 2 3; do enc m$i bat_middle_$i; done; enc t0 bat_toe_0; enc t1 bat_toe_1
for i in 0 1 2 3 4; do enc b$i bat_block_$i; done
enc et0 bat_edge_thick_0; enc et1 bat_edge_thick_1; enc en0 bat_edge_thin_0; enc en1 bat_edge_thin_1
