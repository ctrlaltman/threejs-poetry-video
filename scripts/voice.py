"""Only on explicit request: synthesize public/cleared verse one cue at a time."""
import asyncio, json, os, sys, hashlib, subprocess
from pathlib import Path

def cues(c):
    return [c.get('title_read',c['title']+'。')]+[s.get('read',s['line'][:2]+'，'+s['line'][2:]+'。' if len(s['line'])==5 else s['line']+'。') for s in c['shots']]

def key(c, x):
    return hashlib.sha256(json.dumps([c['voice'],c['rate'],x],ensure_ascii=False).encode()).hexdigest()[:24]

def locate(c, d, i):
    return d/'voice'/(key(c,cues(c)[i])+'.mp3')

async def synth(d):
    import edge_tts
    c=json.loads((d/'episode.json').read_text())
    (d/'voice').mkdir(exist_ok=True)
    for i,t in enumerate(cues(c)):
        f=locate(c,d,i)
        if f.exists():continue
        part=f.with_suffix('.part')
        if part.exists(): raise RuntimeError('Check unfinished request before trying again: '+str(part))
        part.touch(exist_ok=False)
        await edge_tts.Communicate(t,c['voice'],rate=c['rate'],pitch='-4Hz').save(str(part))
        subprocess.run(['ffmpeg','-v','error','-xerror','-i',str(part),'-f','null','-'],check=True)
        part.rename(f)
        print('voice',i,f.stat().st_size,flush=True)

if __name__=='__main__':
    if len(sys.argv)!=3 or sys.argv[2]!='--online':
        sys.exit('voice.py DIR --online  (sends title and verse readings for synthesis)')
    asyncio.run(synth(Path(sys.argv[1])))
