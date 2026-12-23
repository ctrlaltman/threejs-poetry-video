"""Voice-first mix for poetry episodes. All accompaniment is deterministic and tonal."""
from pathlib import Path
import numpy as np,subprocess
from scipy.io import wavfile
from scipy.signal import butter,sosfiltfilt,fftconvolve
from scipy.ndimage import uniform_filter1d
sr=48000
import json,sys
from voice import locate
out=Path(sys.argv[1])
c=json.loads((out/'timeline.json').read_text())
episode=out.parent.parent
mode=sys.argv[2]
duration=c['duration']
N=round(sr*duration)
pi=np.pi
time=np.arange(N)/sr
def smooth(x):
 a=np.clip(x,0,1);return a*a*(3-2*a)
def cutoff(x,hz,kind,n=2):
 return sosfiltfilt(butter(n,hz,btype=kind,fs=sr,output='sos'),x,axis=0)
def rms(x):return np.mean(x**2)**.5
def env(x,ms):
 return np.sqrt(np.maximum(0,uniform_filter1d(x*x,round(ms*sr/1000))))
def write(name,x):wavfile.write(out/(name+'.wav'),sr,x.astype(np.float32))
narr=np.zeros(N);duck=np.ones(N)
intervals=[(0,c['intro'],c['title'])]+[(s['start']+s['lead'],s['end']-(.55 if j==len(c['shots'])-1 else .04),s['line']) for j,s in enumerate(c['shots'])]
for i,(a,b,name) in enumerate(intervals):
 if mode=='music':break
 path=(episode/'recordings'/f'{i:02}.wav') if mode=='local' else locate(c,episode,i)
 if not path.exists():raise FileNotFoundError(f'缺少第 {i} 段音频，检查录音或语音缓存。{path}')
 x=np.frombuffer(subprocess.check_output(['ffmpeg','-nostdin','-v','error','-i',path,'-vn','-ar',str(sr),'-ac','1','-f','f32le','-']),dtype='<f4').astype(float)
 x=cutoff(x,74,'highpass');x=cutoff(x,11100,'lowpass',4)
 q=env(x,8);active=np.flatnonzero(q>max(.00085,q.max()*.0056))
 if not active.size:raise ValueError(f"第 {i} 段没有可用人声")
 x=x[max(0,active[0]-3000):active[-1]+4200]
 sec=len(x)/sr
 if sec>b-a-.22:raise ValueError(f'{name} 朗读 {sec:.2f}s，需留出至少 {sec+.4:.2f}s，请扩展该句或重录，不能截字')
 start=a+min(.65,(b-a-sec)*.42)
 t=np.arange(len(x))/sr
 # Gentle wide-band levelling and reduction of strong sibilants only.
 hi=cutoff(x,4700,'highpass')
 x-=hi*.37*smooth((env(hi,31)-.003)/.028)
 amp=env(x,82)
 x=x/(1+(amp/.105)**2)**.16
 x=x*.106/rms(x)*smooth(t/.037)*smooth((sec-t)/.074)
 a=round(start*sr);narr[a:a+len(x)]=x
 duck*=1-.47*smooth((time-start+.45)/.5)*smooth((start+sec+.61-time)/.71)
 print(i,name,round(start,3),round(start+sec,3),'rms',round(rms(x),3),'peak',round(np.abs(x).max(),3),flush=True)
# Long, softly picked notes between lines. No rain, rustle, breath, click or random noise generator.
bed=np.zeros((N,2))
def place(a,x,pan):
 i=round(a*sr);j=min(i+len(x),N)
 bed[i:j]+=x[:j-i,None]*np.sqrt([1-pan,1+pan])
def hz(k):return 440*2**((k-69)/12)
def pluck(a,k,v,pan=-.2):
 t=np.arange(int(4.7*sr))/sr;f=hz(k)
 th=2*pi*(f*t+.00012*f*(1-np.exp(-20*t)))+.016*np.sin(28*t)
 z=sum(l*np.sin(h*th*(1+.000049*h*h)+.16*h)*np.exp(-t*(1.07+.27*h)) for h,l in enumerate([0,1,.52,.21,.089,.063,.032,.011]) if h)
 place(a,z*v*smooth(t/.017)*smooth((t[-1]-t)/.46),pan)
def flute(a,k,span,v):
 s=np.arange(int(span*sr))/sr;f=hz(k)
 th=2*pi*f*(s-.0005*(1-np.exp(-21*s)))+.14*np.sin(s*29)*smooth(s/.49)
 x=np.sin(th)+.18*np.sin(2*th+.13)+.035*np.sin(3*th)
 place(a,x*v*smooth(s/.27)*smooth((span-s)/.47),.26)
shift=c.get('music',0)
for j,(a,b,_) in enumerate(intervals):
 root=[50,47,43,45,50,47,43,45][j%8]+shift if j<len(intervals)-1 else 50+shift
 for k,v,pan in ((root,.068,-.38),(root+7,.047,.1),(root+12,.039,.36)):
  pluck(a+.02+.014*(k-root),k,v,pan)
 span=b-a
 if span>2.8:flute(b-1.46,root+14 if j<len(intervals)-1 else root+12,1.21,.017)
 if j==len(intervals)-1:pluck(b-.71,root+19,.035,.14)
bed=cutoff(bed,3450,'lowpass',3)
# Smooth stereo reflections of melodic instruments only.
wet=bed.copy()
for d,g in [(.102,.14),(.184,.093),(.357,.06),(.554,.037)]:
 delay=round(d*sr);wet[delay:]+=bed[:-delay,::-1]*g
wet*=duck[:,None]*smooth(time[:,None]/.08)*smooth((duration-time[:,None])/1.82)
speech=np.repeat(narr[:,None],2,axis=1)
final=speech+wet
gain=min(1,.794/np.max(np.abs(final)))
print('gain',gain,'peak out',np.max(np.abs(final*gain)),'speech/background dB',20*np.log10(rms(speech)/rms(wet)) if mode!="music" else "music only")
write('premix',final*gain)
