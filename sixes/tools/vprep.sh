#!/bin/sh
# compare dist-share to the last deployed manifest; stage base64 of changed files; write files.json
cd /workspace/scout-smash/dist-share
find . -type f | sed 's|^\./||' | sort | while read f; do echo "$f $(sha1sum "$f" | cut -c1-40) $(stat -c%s "$f")"; done > /tmp/newman.txt
cd /workspace/scout-smash/vupload; rm -f *.b64
awk 'NR==FNR{o[$2]=1;next} !($2 in o)' manifest.txt /tmp/newman.txt > /tmp/changed.txt
while read f s z; do base64 -w0 "../dist-share/$f" > "$s.b64"; done < /tmp/changed.txt
node -e "const l=require('fs').readFileSync('/tmp/newman.txt','utf8').trim().split('\n').map(x=>x.split(' '));require('fs').writeFileSync('files.json',JSON.stringify(l.map(([file,sha,size])=>({file,sha,size:+size}))))"
cat /tmp/changed.txt
