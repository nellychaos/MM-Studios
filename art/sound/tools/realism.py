import numpy as np,subprocess,os,json
SR=44100; FS='/tmp/fs/'  # FS: the downloaded Freesound previews, named ID.mp3 (art/sound/LICENSES.md). The Sixes beds are re-encoded at 48k after this.
def L(p,ss=0,t=None):
    a=['ffmpeg','-v','0','-ss',str(ss)]+(['-t',str(t)] if t else [])+['-i',p,'-ac','1','-ar',str(SR),'-af','highpass=f=40','-f','f32le','-']
    return np.frombuffer(subprocess.run(a,capture_output=True).stdout,np.float32).copy()
def enc(x,out,br='64k',lufs=None,peak=None):
    if peak: x=x*(10**(peak/20)/max(1e-9,np.abs(x).max()))
    af=['-af',f'loudnorm=I={lufs}:TP=-1.5:LRA=11'] if lufs else []
    subprocess.run(['ffmpeg','-v','0','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-']+af+['-ar','44100','-c:a','aac','-b:a',br,'-movflags','+faststart',out],input=x.astype(np.float32).tobytes(),check=True)
def loop(x,xf=2.0):  # equal-power crossfade tail into head
    n=int(xf*SR); a=np.sqrt(np.linspace(0,1,n)); y=x[n:].copy(); y[-n:]=y[-n:]*np.sqrt(1-a**2)+x[:n]*a; return y
def shot(src,at,dur,pre=0.01,fo=0.04):
    x=L(src,max(0,at-pre),dur); n=int(fo*SR); x[-n:]*=np.linspace(1,0,n); x[:64]*=np.linspace(0,1,64); return x
def onset(x):
    e=np.abs(x); return max(0,int(np.argmax(e>0.3*e.max()))-80)
import sys
ROOT=sys.argv[1] if len(sys.argv)>1 else '.'
SM=ROOT+'/smash/assets/audio/'; SX=ROOT+'/sixes/prototype/assets/audio/'; SH=ROOT+'/core/audio/shared/'
# ---- Smash beds (-16 LUFS loops)
enc(loop(L(FS+'479289.mp3',20,26)),SM+'court_clay.m4a',lufs=-16)
enc(loop(L(FS+'114052.mp3',54,16)),SM+'court_match.m4a',lufs=-16)
# applause takes (tennis), peak -6
for i,(s,d) in enumerate([(0,7),(6.5,7.5)]):
    x=L(FS+'438391.mp3',s,d); n=int(1.2*SR); x[-n:]*=np.linspace(1,0,n); x[:2000]*=np.linspace(0,1,2000); enc(x,SH+f'crowd_applause_tennis_{i}.m4a',peak=-6)
# volley takes from real close rally 490341
vt=[21.09,21.68,22.61,23.19,23.75,24.33,24.9,25.46]
for i,t in enumerate(vt):
    x=shot(FS+'490341.mp3',t,0.2); enc(x,SM+f'hit_volley_{i+4}.m4a',peak=-1)
# ---- Sixes
x=L(FS+'594342.mp3'); h=441; e=np.array([np.abs(x[i:i+h]).max() for i in range(0,len(x)-h,h)])
ons=[0.89,1.23,1.64,2.03,2.47,2.82,3.36,3.84,4.64,5.03,5.5,5.84,6.32,6.73,7.15,7.56,7.97,8.42,8.85,9.27,9.69,10.08,10.47,10.87,11.4,11.82,12.27,12.67,13.1,13.56,13.95,14.33,14.77,15.17,15.57,15.95,16.41,16.9,17.38,17.88,18.33,19.16,19.64,20.12,20.54,20.99,21.42,21.87,22.31,22.67,23.1]
pk=sorted(ons,key=lambda t:-e[int(t*100):int(t*100)+5].max())
loud,soft=pk[:6],pk[-12:-8]
for i,t in enumerate(loud): enc(shot(FS+'594342.mp3',t,0.32),SX+f'bat_willow_{i}.m4a',peak=-1)
for i,t in enumerate(soft): enc(shot(FS+'594342.mp3',t,0.22),SX+f'bat_block_{i}.m4a',peak=-3)
for i,t in enumerate([0.21,1.57,3.02,4.53,6.63]):
    if i<4: enc(shot(FS+'478238.mp3',t,0.6,fo=0.15),SX+f'stumps_{i+3}.m4a',peak=-1)
enc(shot(FS+'386228.mp3',0,0.7,pre=0,fo=0.2),SX+'stumps_7.m4a',peak=-1)
enc(loop(L(FS+'575763.mp3',90,24)),SX+'ground_bed.m4a',lufs=-16)
enc(loop(L(FS+'141249.mp3',4,22)),SH+'crowd_cricket_bed.m4a',lufs=-16)
for i,(s,d) in enumerate([(10,8),(40,8)]):
    x=L(FS+'141254.mp3',s,d); n=int(2*SR); x[-n:]*=np.linspace(1,0,n); x[:int(.4*SR)]*=np.linspace(0,1,int(.4*SR)); enc(x,SH+f'crowd_swell_{i}.m4a',peak=-4)
print('ok')
