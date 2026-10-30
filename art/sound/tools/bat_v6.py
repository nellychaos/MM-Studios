# v6 (2026-10-29): cricket bat contact by category, from real recordings (see LICENSES.md).
# Base: 451446 (real cricket game, bat on ball, CC0). Middle takes get a quiet layer of a real wooden bat on a hard ball (93136, CC BY 4.0) for crack.
# python3 art/sound/tools/bat_v6.py /tmp/fs   (run from repo root)
import sys,subprocess,numpy as np
SR=48000; FS=sys.argv[1]; OUT='sixes/prototype/assets/audio/'
def L(f,t,d,af):
    a=['ffmpeg','-v','0','-ss','%.3f'%t,'-t',str(d),'-i',f'{FS}/{f}.mp3','-ac','1','-ar',str(SR),'-af',af,'-f','f32le','-']
    return np.frombuffer(subprocess.run(a,capture_output=True,check=True).stdout,np.float32).copy()
def peak_at(x): return int(np.argmax(np.abs(x[:int(0.03*SR)+int(0.01*SR)])))
def shape(x,keep,fo):
    n=min(len(x),int(keep*SR)); x=x[:n].copy(); b=int(fo*SR); x[-b:]*=np.linspace(1,0,b)**2; x[:48]*=np.linspace(0,1,48); return x
def enc(x,out,pk):
    x=x/(np.abs(x).max()+1e-9)*pk
    subprocess.run(['ffmpeg','-v','0','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-c:a','aac','-b:a','96k','-movflags','+faststart',out],input=x.astype(np.float32).tobytes(),check=True)
def take(t,af,pre=0.012): return L(451446,t-0.02,0.6,af)
def align(x,pre=0.006):  # start each take 6 ms before its peak
    k=int(np.argmax(np.abs(x[:int(0.06*SR)]))); return x[max(0,k-int(pre*SR)):]
# middle: sharp woody crack with body and a short ring
MID='highpass=f=90,equalizer=f=280:t=q:w=0.8:g=4,equalizer=f=1800:t=q:w=0.9:g=2.5,aecho=0.8:0.35:6|11|17:0.22|0.14|0.08'
crack=[align(L(93136,t-0.02,0.4,'highpass=f=900,lowpass=f=5000')) for t in (4.899,10.778,15.721,20.840)]
for i,t in enumerate([37.909,84.448,294.912,74.966,333.695,236.699]):
    x=align(take(t,MID)); c=crack[i%4]; x/=np.abs(x).max(); c=c/np.abs(c).max()*0.3; n=min(len(x),len(c)); x[:n]+=c[:n]
    enc(shape(x,0.42,0.25),OUT+f'bat_middle_{i}.m4a',0.89)
# toe: duller, thuddy, short, a slight jarring clunk
TOE='highpass=f=80,lowpass=f=2200,equalizer=f=200:t=q:w=1:g=3,equalizer=f=520:t=q:w=2.5:g=3,equalizer=f=3500:t=q:w=1:g=-4'
for i,t in enumerate([243.838,191.740,23.754,129.575]): enc(shape(align(take(t,TOE)),0.16,0.09),OUT+f'bat_toe_{i}.m4a',0.8)
# edge: thin, clicky, higher, a quick tick
EDGE='highpass=f=1400,equalizer=f=4500:t=q:w=1:g=3,asetrate=%d,aresample=%d'%(int(SR*1.12),SR)
for i,t in enumerate([271.747,153.735,167.050,186.519]): enc(shape(align(take(t,EDGE)),0.08,0.05),OUT+f'bat_edge_{i}.m4a',0.7)
