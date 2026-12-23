"""Prepare an isolated episode, render WebGPU takes and keep verified shot caches."""
import argparse,base64,contextlib,functools,hashlib,http.server,json,math,os,pathlib,platform,shutil,subprocess,sys,tempfile,threading,time
from pathlib import Path
from voice import cues,locate
ROOT=Path(__file__).resolve().parents[1]
BANK=ROOT/'assets'/'stage'
SCENES='lake leaf pines stream walk boat petal home mooring dusk reflection'.split()
FPS=60
def check(test,reason):
    if not test:raise ValueError(reason)
def run(*args,**kw):return subprocess.run([str(x) for x in args],check=True,**kw)
def read(f):return json.loads(f.read_text(encoding='utf-8'))
def save(f,value):f.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def digest(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def ident(data):
    return hashlib.sha256(json.dumps(data,sort_keys=True,ensure_ascii=False).encode()).hexdigest()[:18]
def stamp(v):
    n=round(v*1000);return f'{n//3600000:02}:{n//60000%60:02}:{n//1000%60:02},{n%1000:03}'
def plan(d):
    c=read(d/'episode.json')
    for k,limit in [('title',10),('author',6)]:
        check(isinstance(c[k],str) and 0<len(c[k].strip())<=limit,'检查'+k+'，长题请用短题并在简介留全名')
    check(1.6<=c['intro']<=8 and len(c['shots'])>0,'片头或诗句数量无效')
    c['intro']=round(c['intro']*FPS)/FPS
    n=0;subs=[(0,c['intro'],c['title']+' · '+c['author'])]
    for i,s in enumerate(c['shots']):
        check(s['scene'] in SCENES,'未注册的场景 '+s['scene'])
        check(0<len(s['line'].strip())<=20 and '\n' not in s['line'],'单行字幕请限制在 1–20 字')
        check(1.8<=s['seconds']<=25 and s.get('beat','').strip(),'检查时长或可见动作')
        if 'camera' in s:
            check(len(s['camera'])==2 and all(len(p)==7 and all(math.isfinite(x) for x in p) and 5<p[-1]<125 for p in s['camera']),'起止机位均为 xyz、目标 xyz 和垂直视角')
            check(s['scene']!='walk' or s['camera'][0][:3]==s['camera'][1][:3],'平面石路的行走镜头须固定光心')
        lead=c['intro'] if not i else 0
        frames=round((s['seconds']+lead)*FPS)
        if s['scene']=='walk':check(frames==276,'内置 walk 步态按 276 帧标定，变时后要重新检查')
        if i==len(c['shots'])-1:check(s['seconds']>=3,'末句需留淡出时间')
        s.update(start=n/FPS,end=(n+frames)/FPS,frames=frames,duration=frames/FPS,lead=lead)
        subs.append((n/FPS+lead,(n+frames)/FPS-(.55 if i==len(c['shots'])-1 else .04),s['line']))
        n+=frames
    c.update(duration=n/FPS,frames=n)
    return c,subs
def write_plan(c,subs,out):
    save(out/'timeline.json',c)
    (out/'poem.srt').write_text(''.join(f'{i+1}\n{stamp(a)} --> {stamp(b)}\n{t}\n\n' for i,(a,b,t) in enumerate(subs)),encoding='utf-8')
    (out/'storyboard.md').write_text('# '+c['title']+' · '+c['author']+'\n\n'+'\n'.join(f"- {s['start']:.2f}–{s['end']:.2f} 秒　{s['line']}　{s['beat']}" for s in c['shots'])+'\n')
def meta(p):
    data=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,nb_frames,r_frame_rate,width,height,sample_rate,duration','-of','json',str(p)]))
    return data['streams']
def three(d):
    lib=os.environ.get('POETRY_THREE')
    choices=([Path(lib)] if lib else [])+[d/'node_modules/three',ROOT.parent.parent/'experiments/autumn/node_modules/three']
    for p in choices:
        if (p/'package.json').exists() and read(p/'package.json')['version']=='0.187.0':return p.resolve()
    raise RuntimeError('需 three 0.187.0。请在集目录 npm install --ignore-scripts，或设置 POETRY_THREE 指向相应 three 包目录')
class Local(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
@contextlib.contextmanager
def studio(d,c,w):
    from playwright.sync_api import sync_playwright
    template=d/'stage'
    deps=three(d)
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        site=Path(tmp)
        for f in template.iterdir():
            if f.is_file() and f.suffix in ('.html','.js'):shutil.copy(f,site/f.name)
        (site/'assets').symlink_to((template/'assets').resolve(),target_is_directory=True)
        (site/'node_modules').mkdir()
        (site/'node_modules'/'three').symlink_to(deps,target_is_directory=True)
        save(site/'timeline.json',c)
        with http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Local,directory=tmp)) as server:
            threading.Thread(target=server.serve_forever,daemon=True).start()
            try:
                opts=['--enable-gpu','--disable-background-timer-throttling']
                if sys.platform=='darwin':opts+=['--use-angle=metal']
                chrome=os.getenv('POETRY_BROWSER') or next((x for x in ('/Applications/Google Chrome 2.app/Contents/MacOS/Google Chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome') if Path(x).exists()),None)
                b=pw.chromium.launch(headless=True,args=opts,executable_path=chrome)
                page=b.new_page(viewport={'width':w,'height':w*9//16})
                errors=[]
                page.on('pageerror',lambda e:errors.append(str(e)))
                url=f'http://127.0.0.1:{server.server_port}/'
                page.goto(url+'?step',timeout=90000)
                if errors:raise RuntimeError(errors)
                page.wait_for_function('window.stageReady',timeout=60000)
                gpu=page.evaluate("""async()=>{const a=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});return [a.info.vendor,a.info.architecture,a.info.isFallbackAdapter]}""")
                print('WebGPU',gpu,flush=True)
                check(not gpu[2],'未取得硬件 WebGPU 适配器')
                yield page,errors,gpu
                b.close()
            finally:server.shutdown()
def snapshot(page,i,local):
    return base64.b64decode(page.evaluate('p=>window.renderAt(...p)',[i,local,.967]))
def preview(d,c,out):
    with studio(d,c,960) as (pg,errors,gpu):
        (out/'title.jpg').write_bytes(snapshot(pg,0,c['intro']*.5))
        for i,s in enumerate(c['shots']):
            (out/f'{i+1:02}.jpg').write_bytes(snapshot(pg,i,(s['duration']+s['lead'])*.5))
        check(not errors,errors)
def source_id(d):
    return ident([(str(p.relative_to(d)),digest(p)) for p in sorted((d/'stage').rglob('*')) if p.is_file()])
def key(c,s,i,source,w):
    last=i==len(c['shots'])-1
    return ident([source,w,FPS,'capture-1',s['line'],s['scene'],s.get('camera'),s['frames'],last,
                  [c['title'],c['author'],c['intro']] if not i else None])
def check_media(p,s,w):
    info=meta(p)[0]
    check(int(info['nb_frames'])==s['frames'] and info['r_frame_rate']=='60/1' and info['width']==w and info['height']==w*9//16,p)
def capture(d,c,w,out):
    dest=d/'cache';dest.mkdir(exist_ok=True)
    source=source_id(d);files=[];stats=[];poses=[]
    with studio(d,c,w) as (page,errors,gpu):
        for i,s in enumerate(c['shots']):
            start=time.monotonic();h=key(c,s,i,source,w)
            movie=dest/(h+'.mp4');record=movie.with_suffix('.json')
            cached=movie.exists() and record.exists() and read(record)['sha']==digest(movie)
            if not cached:
                coords=[]
                with tempfile.TemporaryDirectory(dir=dest) as tmp:
                    root=Path(tmp)
                    for n in range(s['frames']):
                        (root/f'{n:05}.jpg').write_bytes(snapshot(page,i,n/FPS))
                        if s['scene']=='walk':coords.append([n,page.evaluate('window.poseSample')])
                        if errors:raise RuntimeError(errors)
                    vf="scale=in_range=full:in_color_matrix=bt601:out_color_matrix=bt709:out_range=tv,format=yuv420p,tpad=stop=1:stop_mode=clone,tmix=frames=3:weights='1 2 1':scale=0.25,trim=start_frame=1,setpts=PTS-STARTPTS"
                    run('ffmpeg','-loglevel','error','-framerate',FPS,'-i',root/'%05d.jpg','-vf',vf,'-an','-c:v','libx264','-preset','veryfast','-threads','8','-crf','16','-maxrate','12M','-bufsize','16M','-profile:v','high','-level:v','4.2','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-color_range','tv','-video_track_timescale','60000',root/'shot.mp4')
                    check_media(root/'shot.mp4',s,w)
                    (root/'shot.mp4').replace(movie)
                    save(record,dict(sha=digest(movie),poses=coords))
            check_media(movie,s,w);files.append(movie)
            if s['scene']=='walk':
                poses.extend([[round(s['start']*FPS)+n,o] for n,o in read(record)['poses']])
            stats.append(dict(index=i+1,key=h,scene=s['scene'],frames=s['frames'],reused=cached,seconds=round(time.monotonic()-start,2)))
            print(stats[-1],flush=True)
        check(not errors,errors)
    save(out/'capture.json',dict(gpu=gpu,shots=stats))
    if poses:(out/'poses.jsonl').write_text(''.join(json.dumps(x)+'\n' for x in poses))
    return files
def complete(d,c,out,w,mode):
    with (out/'voice.log').open('w') as log:
        run(sys.executable,Path(__file__).with_name('score.py'),out,mode,stdout=log)
    started=time.monotonic()
    parts=capture(d,c,w,out)
    manifest=out/'clips.txt'
    manifest.write_text(''.join("file '../../cache/"+p.name+"'\n" for p in parts))
    video=out/'film.mp4'
    # loudnorm uses 100 ms blocks. Complete the last block with silence,
    # then keep exactly 800 audio samples per frame at 48 kHz and 60 fps.
    samples=c['frames']*800
    af='loudnorm=I=-17:TP=-2.5:LRA=10'
    if samples%4800:
        af=f'apad=whole_len={(samples+4799)//4800*4800},'+af+f',aresample=48000,atrim=end_sample={samples}'
    run('ffmpeg','-nostdin','-v','error','-f','concat','-safe','0','-i',manifest,
        '-i',out/'premix.wav','-map','0:v','-map','1:a','-c:v','copy','-bsf:v','h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1','-c:a','aac','-b:a','256k',
        '-af',af,'-ar','48000','-ac',2,'-movflags','+faststart',
        '-metadata','title='+c['title']+' · '+c['author'],video)
    check_media(video,c,w)
    tracks=meta(video)
    check(len(tracks)==2 and all(abs(float(s['duration'])-c['duration'])<.021 for s in tracks),'请查剪辑时间基或音频长度')
    with (out/'qa.log').open('w') as log:
        run(sys.executable,ROOT/'scripts/contact_sheet.py',video,'-o',out/'contact.png','--width','352','--cols','3','--rows','3','--expect-fps','60','--expect-size',f'{w}x{w*9//16}',stdout=log,stderr=subprocess.STDOUT)
    with (out/'decode.log').open('w') as log:
        run('ffmpeg','-hide_banner','-nostdin','-xerror','-i',video,'-vf','blackdetect=d=0.2:pix_th=0.046,freezedetect=n=-58dB:d=0.35','-af','ebur128=peak=true','-f','null','-',stderr=log)
    decode=(out/'decode.log').read_text()
    flags=[x.strip() for x in decode.splitlines() if any(k in x for k in ('freeze_start','black_start:'))]
    report=dict(title=c['title'],author=c['author'],audio=mode,sha256=digest(video),bytes=video.stat().st_size,streams=tracks,review=flags,render_and_check_seconds=round(time.monotonic()-started,1))
    save(out/'result.json',report);print(report)
def main():
    p=argparse.ArgumentParser(description='Three.js poem film series')
    p.add_argument('action',choices=['new','plan','preview','render'])
    p.add_argument('directory',type=Path)
    p.add_argument('--from-poem',default='jiande',choices=['autumn','jiande'])
    p.add_argument('--version',default='v1')
    p.add_argument('--draft',action='store_true',help='960x540 instead of 1920x1080')
    p.add_argument('--audio',choices=['cached','local','music'],default='cached')
    a=p.parse_args();d=a.directory.resolve()
    if a.action=='new':
        d.mkdir(exist_ok=False,parents=True)
        shutil.copytree(BANK,d/'stage')
        shutil.copy(BANK/'package.json',d)
        shutil.copy(ROOT/'assets/poems'/(a.from_poem+'.json'),d/'episode.json')
        for notice in (ROOT/'assets').glob('*LICENSE'):shutil.copy(notice,d)
    c,subs=plan(d)
    if a.action in ('new','plan'):
        out=d/'plan';out.mkdir(exist_ok=True)
    else:
        check(a.version and all(x.isalnum() or x in '-_' for x in a.version),'版本号只能用文字、数字、短横线和下划线')
        out=d/('preview' if a.action=='preview' else 'renders')/a.version
        check(not out.exists(),'版本已存在，改用新的 --version，原片和已有分镜不受影响')
        out.mkdir(parents=True)
    write_plan(c,subs,out);print(out, c['frames'],'frames',c['duration'],'seconds',flush=True)
    if a.action=='preview':preview(d,c,out)
    if a.action=='render':complete(d,c,out,960 if a.draft else 1920,a.audio)

if __name__=='__main__':main()
