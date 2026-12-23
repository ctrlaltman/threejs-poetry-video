"""Check recorded actor-space poses and export stabilized film strips for visual review."""
import json, math, sys
from pathlib import Path
import numpy as np
import cv2
cv2.setNumThreads(2)
def unit(v):return v/np.linalg.norm(v)
def camera(s,n,width):
    f=n/s['frames']
    if 'camera' in s:
        a,b=np.array(s['camera'])
        v=a+(b-a)*f*f*(3-2*f)
        e,target,deg=v[:3],v[3:6],v[6]
    else:
        e=np.array([-.25,-1.02,-.23]);target=np.array([.095+1.95*f,-1.295+.19*f,-9]);deg=43.3-9.4*f
    z=unit(target-e);x=unit(np.cross(z,[0,1,0]));y=np.cross(z,x)
    h=width*9/32;fl=h/math.tan(math.radians(deg)/2)
    a=np.array([[fl,0,width/2],[0,fl,h],[0,0,1]])@np.vstack((x,y,z))
    return a,e
def check(folder):
    c=json.loads((folder/'timeline.json').read_text())
    poses=dict(json.loads(line) for line in (folder/'poses.jsonl').read_text().splitlines())
    v=cv2.VideoCapture(str(folder/'film.mp4'))
    if not v.isOpened():raise ValueError('找不到成片')
    calls=0
    for i,s in enumerate(c['shots']):
        if s['scene']!='walk':continue
        start=round(s['start']*60);N=s['frames']
        frames=[poses[start+j] for j in range(N)]
        for who in (0,1):
            rows=[]
            for j,pair in enumerate(frames):
                a=pair[who];theta=a['yaw'];f=np.array([-math.sin(theta),0,-math.cos(theta)])
                row=[]
                for o in a['obs']:
                    if o.get('gripError',0)>.0001:raise ValueError(f'篮柄脱离，第 {start+j} 帧')
                    for name in ('footW','handW'):row.append((np.array(o[name])-a['root'])@f)
                rows.append(row)
            x=np.array(rows);leg=x[:,0]-x[:,2];arm=x[:,1]-x[:,3]
            opposite=((leg*arm)<0).sum()
            corr=[np.corrcoef(x[:,k],x[:,k+1])[0,1] for k in (0,2)]
            print(i+1,'蓝裙' if not who else '赭裙',opposite,'/',N,'同侧腕踝相关',np.round(corr,4))
            if not (opposite==N and max(corr)<-.94):raise ValueError('摆臂与领先脚不匹配，须查相位')
        strips=[];width=v.get(cv2.CAP_PROP_FRAME_WIDTH)
        for who in (0,1):
            for side in (0,1):
                planted=np.array([j for j,p in enumerate(frames) if p[who]['obs'][side]['planted']],dtype=int)
                groups=[a for a in np.split(planted,np.where(np.diff(planted)>1)[0]+1) if len(a)>7]
                if not groups:raise ValueError('缺少平踩段')
                for a in groups:
                    j=int(a[0]);r=frames[j][who];q=np.array(r['obs'][side]['footW'])+r['scale']*np.array([.022,-.071,-.022])
                    A,e=camera(s,j,width);p=A@(q-e);x,y=p[:2]/p[2];z=width/1920
                    if not (60*z<x<width-60*z and 30*z<y<width*9/16-36*z):raise ValueError('鞋底不在画内')
                    crop=np.array([[z,0,x-60*z],[0,z,y-30*z],[0,0,1]])
                    tiles=[]
                    v.set(cv2.CAP_PROP_POS_FRAMES,start+j)
                    picks=set(np.round(np.linspace(a[0],a[-1],6)).astype(int))
                    for n in a:
                        ok,frame=v.read()
                        if not ok:raise ValueError('画面未读完')
                        if n in picks:
                            B,eye=camera(s,n,width)
                            if not np.allclose(e,eye):raise ValueError('固定光心条件不成立')
                            tiles.append(cv2.warpPerspective(frame,B@np.linalg.inv(A)@crop,(120,66),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP))
                    print('蓝赭'[who],'左右'[side],start+j,start+int(a[-1]))
                    strips.append(np.hstack(tiles))
        calls+=1
        if not cv2.imwrite(str(folder/f'feet-{i+1:02}.png'),np.vstack(strips)):raise ValueError('稳像图未写入')
    v.release()
    if not calls:raise ValueError('没有内置 walk 镜头')
    print('摆臂核验通过。请逐行核对 feet 图中鞋底与石缝，遮挡时检查相邻帧。')
if __name__=='__main__':check(Path(sys.argv[1]))
