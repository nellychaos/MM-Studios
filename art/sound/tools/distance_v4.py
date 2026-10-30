# v4 (2026-10-29): further back. Per-game chains, transient softening (fast compressor before the filters), a wider room.
# v3 (2026-10-29): broadcast distance. Re-cuts speech-free windows (checked with faster-whisper small)
# and pushes every crowd/bed file back: HPF 120 Hz, LPF 2.4 kHz, high shelf -5 dB @ 3.5 kHz, small room reverb.
# Run from repo root: python3 art/sound/tools/distance_v3.py /tmp/fs
import sys,subprocess,numpy as np,os
SR=48000; FS=sys.argv[1]
def chain(lp): return ('highpass=f=130,acompressor=threshold=-26dB:ratio=5:attack=1:release=60:knee=6,'
    f'lowpass=f={lp}:p=2,lowpass=f={lp*1.4:.0f},treble=g=-3:f={lp*0.8:.0f}:t=s:w=0.5,'
    'aecho=0.8:0.6:37|61|97|149|211:0.25|0.2|0.15|0.1|0.06')
CRI=chain(1700); TEN=chain(2000); SHR=chain(1850); CHAIN=SHR
def L(p,ss=0,t=None,af=CHAIN):
    a=['ffmpeg','-v','0','-ss',str(ss)]+(['-t',str(t)] if t else [])+['-i',p,'-ac','1','-ar',str(SR),'-af',af,'-f','f32le','-']
    return np.frombuffer(subprocess.run(a,capture_output=True,check=True).stdout,np.float32).copy()
def enc(x,out,lufs=None,peak=None,br='32k'):
    af=['-af',f'loudnorm=I={lufs}:TP=-2'] if lufs else []
    if peak: x=x/(np.abs(x).max()+1e-9)*peak
    subprocess.run(['ffmpeg','-v','0','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-']+af+['-ar','22050','-c:a','aac','-b:a',br,'-movflags','+faststart',out],input=x.astype(np.float32).tobytes(),check=True)
def loop(x,xf=2.0):
    n=int(xf*SR); t=np.linspace(0,np.pi/2,n); h=x[:n]*np.sin(t)+x[-n:]*np.cos(t); return np.concatenate([h,x[n:-n]])
def fades(x,fi=0.25,fo=0.6):
    a=int(fi*SR); b=int(fo*SR); x[:a]*=np.linspace(0,1,a)**2; x[-b:]*=np.linspace(1,0,b)**2; return x
SH='core/audio/shared/'; SM='smash/assets/audio/'; SX='sixes/prototype/assets/audio/'
f=lambda i:f'{FS}/{i}.mp3'
# beds (loops)
enc(loop(L(f(575763),100,24,CRI)),SH+'crowd_cricket_bed.m4a',lufs=-16)   # was 141249: player calls "No", "Yep", "Wait"
enc(loop(L(f(575763),200,24,CRI)),SX+'ground_bed.m4a',lufs=-16)
enc(loop(L(f(114052),54,18,TEN)),SM+'court_match.m4a',lufs=-16)
enc(loop(L(f(479289),20,20,TEN)),SM+'court_clay.m4a',lufs=-16)
# reactions: real crowds in a venue, never single studio takes
R={'crowd_ooh_0':(141254,12.5,5),'crowd_ooh_1':(141254,39,5),'crowd_ooh_2':(114052,145,5.5),'crowd_ooh_3':(114052,230,5),
   'crowd_gasp_0':(141254,13.6,3),'crowd_groan_0':(114052,152,4),'crowd_groan_1':(141254,15,4.5),'crowd_groan_2':(114052,233,4.5)}
for k,(i,s,d) in R.items(): enc(fades(L(f(i),s,d),0.35,1.2),SH+k+'.m4a',peak=0.5)
# the tennis applause take loses its first 0.6 s (a voice at the start)
enc(fades(L(f(438391),0.6,None,TEN),0.2,0.8),SH+'crowd_applause_tennis_0.m4a',peak=0.6)
# the rest of the existing crowd files: same distance chain in place
for p in [SH+x for x in os.listdir(SH) if x.startswith('crowd_') and x[:-4] not in R and x[:-4] not in ('crowd_cricket_bed','crowd_applause_tennis_0')]:
    x=L(p,0.35); bed='bed' in p
    enc(x if bed else fades(x,0.2,0.6),p+'.tmp.m4a',lufs=-16 if bed else None,peak=None if bed else 0.6); os.replace(p+'.tmp.m4a',p)
