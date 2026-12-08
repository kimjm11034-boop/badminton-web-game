# Portrait door film: same camera/door model as .cache/door-render/render.py, any source size (2026-12-08).
# usage: python tools/render-door-portrait.py <kind arena|lesson|shop> <exterior.png> <inside.png> "x0,y0,x1,y1" <out.mp4> [W H]
import cv2 as cv
import numpy as np
from pathlib import Path
import math, subprocess, sys
cv.setNumThreads(4)
kind, EXT, INS, BOX, OUT = sys.argv[1:6]
W, H = (int(sys.argv[6]), int(sys.argv[7])) if len(sys.argv) > 7 else (720, 1080)
FPS = 30
N = 155
F = 1400
def imread(p): return cv.imdecode(np.fromfile(p, dtype=np.uint8), cv.IMREAD_COLOR)
ext0 = imread(EXT); SH, SW = ext0.shape[:2]
ins0 = cv.resize(imread(INS), (SW, SH), interpolation=cv.INTER_AREA)
SCALE = W / SW
centre = np.array([SW / 2, SH / 2])
locations = {kind: (None, None, tuple(int(v) for v in BOX.split(',')))}
def smooth(t):
    t=np.clip(t,0,1)
    return t*t*(3-2*t)
def leaf(kind,w,h,left,ext):
    # Material coordinates are fixed to the leaf, including hardware and the reflected evening sky.
    rng=np.random.default_rng(4)
    yy,xx=np.indices((h,w),dtype=np.float32)
    pane = np.zeros((h,w,4),np.uint8)
    refl=cv.resize(cv.flip(ext[0:int(SH*.58),0:int(SW*.45)],1),(w,h))
    refl=cv.GaussianBlur(refl,(0,0),3)
    pane[:,:,:3]=(refl*.5 + np.array([81,62,45])).clip(0,255)
    pane[:,:,3]=(59+21*(1-yy/h)+22*np.exp(-((xx/w+yy/h*.64-.73)/.09)**2)).astype(np.uint8)
    # An inset, bevelled timber/metal profile with warm bevel highlights.
    def rail(x0,y0,x1,y1,kindmat,bevel=3):
        x0,y0=max(0,round(x0)),max(0,round(y0));x1,y1=min(w,round(x1)),min(h,round(y1))
        if x1<=x0 or y1<=y0:return
        ry,rx=yy[y0:y1,x0:x1],xx[y0:y1,x0:x1]
        if kindmat=='wood':
            base=[41,77,114];across=rx if y1-y0>x1-x0 else ry
            grain=np.sin(across*1.5+.3*np.sin(ry*.035)) * 5 + 5*np.sin(across*.21)
        elif kindmat=='green':
            base=[78,97,55];grain=1.4*np.sin(rx*.7)
        elif kindmat=='brass':
            base=[72,144,190];grain=5*np.cos(rx*.81)
        else:
            base=[57,62,63];grain=1.3*np.sin(ry)
        hi=np.minimum(rx-x0,ry-y0);lo=np.minimum(x1-1-rx,y1-1-ry)
        tone=grain+36*np.exp(-hi/bevel)-30*np.exp(-lo/bevel)+rng.normal(0,1,rx.shape)
        pane[y0:y1,x0:x1,:3]=np.clip(np.array(base)[None,None,:]+tone[:,:,None],0,255)
        pane[y0:y1,x0:x1,3]=255
    mat={'arena':'metal','lesson':'green','shop':'wood'}[kind]
    b=round(w*{'arena':.038,'lesson':.04,'shop':.052}[kind])
    rail(0,0,w,b,mat);rail(0,h-b,w,h,mat);rail(0,0,b,h,mat);rail(w-b,0,w,h,mat)
    if kind=='shop':
        rail(0,.73*h,w,h,mat)
        for v in (.10,.53):
            rail(v*w,.77*h,(v+.36)*w,.957*h,'wood',8)
        rail(0,.18*h,w,.195*h,mat)
    if kind=='lesson':
        rail(0,h*.68,w,h,mat)
        for x in range(b,w-b,max(8,w//21)):
            rail(x,.69*h,x+3,h-b,mat)
        rail(0,.666*h,w,.699*h,mat)
        rail(w*.495,0,w*.51,h*.676,mat)
    if kind=='arena':
        rail(0,.7*h,w,.711*h,'brass')
    hx=w*(.88 if left else .12)
    hw=max(4,w*.024)
    for hy in (.444,.621):
        rail(hx-2*hw,hy*h,hx+hw,hy*h+hw,'brass')
    rail(hx-hw,.438*h,hx+hw,.638*h,'brass',max(1,hw*.5))
    return pane
def render(kind):
    a,b,(x0,y0,x1,y1)=locations[kind]
    ext,inside=ext0,ins0
    ex=cv.cvtColor(ext,cv.COLOR_BGR2BGRA)
    ex[y0:y1+1,x0:x1+1,3]=0
    count=1 if kind=='shop' else 2
    width=(x1-x0)/count
    leaves=[]
    for i in range(count):
        left=i==0 and count==2
        leaves.append((left,leaf(kind,round(width),y1-y0,left,ext)))
    target=np.array([(x0+x1)/2,y0+(y1-y0)*.47])-centre
    def frame(t):
        door=smooth((t-.34)/1.63)
        walk=smooth((t-.80)/3.78)
        cam=target*smooth(walk*1.45)
        z=1530*walk
        # Project the distant room behind the aperture; it grows more slowly than the near facade.
        initial_scale=max((x1-x0)/SW,(y1-y0)/SH)*1.08
        rs=initial_scale+(1.065-initial_scale)*walk
        mid=centre+target*(1-smooth(walk*1.45))
        if z<F-15:
            relative=F/(F-z)
            lo=np.maximum([0,0],centre+(np.array([x0,y0])-centre-cam)*relative)
            hi=np.minimum([SW,SH],centre+(np.array([x1,y1])-centre-cam)*relative)
            coverage=max(*((mid-lo)/centre),*((hi-mid)/centre))+.004
            # Smooth maximum keeps the room's edges outside the visible opening during the dolly.
            rs=(rs+coverage+math.sqrt((rs-coverage)**2+.0012))*.5
        R=np.float32([[rs*SCALE,0,(mid[0]-centre[0]*rs)*SCALE],[0,rs*SCALE,(mid[1]-centre[1]*rs)*SCALE]])
        base=cv.warpAffine(inside,R,(W,H),flags=cv.INTER_LINEAR,borderMode=cv.BORDER_REPLICATE)
        def project(x,y,depth):
            return (centre+(np.array([x,y])-centre-cam)*F/(depth-z))*SCALE
        def overlay(tex,coords):
            bound=cv.boundingRect(coords.astype(np.float32))
            bx,by=max(0,bound[0]-1),max(0,bound[1]-1)
            endx,endy=min(W,bound[0]+bound[2]+1),min(H,bound[1]+bound[3]+1)
            if endx<=bx or endy<=by:return
            hh,ww=tex.shape[:2]
            Hm=cv.getPerspectiveTransform(np.float32([[0,0],[ww-1,0],[ww-1,hh-1],[0,hh-1]]),np.float32(coords-[bx,by]))
            layer=cv.warpPerspective(tex,Hm,(endx-bx,endy-by))
            roi=base[by:endy,bx:endx];alpha=layer[:,:,3]
            if cv.countNonZero(alpha)==0:return
            mixture=cv.blendLinear(layer[:,:,:3],roi,alpha.astype(np.float32)/255,1-alpha.astype(np.float32)/255)
            roi[:]=mixture
        if z<F-15:
            for i,(left,tex) in enumerate(leaves):
                sign=1 if left else -1
                hinge=x0 if left else x1
                if kind=='lesson':
                    d=width*door*1.01
                    start=x0+i*width+(-d if left else d)
                    px,qx=start,start+width
                    pz=qz=F+5
                else:
                    ang=math.radians(88)*door
                    tip=hinge+sign*width*math.cos(ang)
                    deep=F+width*math.sin(ang)
                    px,qx=(hinge,tip) if left else (tip,hinge)
                    pz,qz=(F,deep) if left else (deep,F)
                coords=np.array([project(px,y0,pz),project(qx,y0,qz),project(qx,y1,qz),project(px,y1,pz)])
                overlay(tex,coords)
            coords=np.array([project(0,0,F),project(SW,0,F),project(SW,SH,F),project(0,SH,F)])
            overlay(ex,coords)
        return base
    args=['C:/ProgramData/chocolatey/bin/ffmpeg.exe','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-preset','slow','-crf',__import__('os').environ.get('CRF','27'),'-pix_fmt','yuv420p','-movflags','+faststart',OUT]
    proc=subprocess.Popen(args,stdin=subprocess.PIPE)
    try:
        for i in range(N):
            img=frame(i/FPS)
            if i==0: cv.imencode('.jpg',img,[cv.IMWRITE_JPEG_QUALITY,84])[1].tofile(OUT.rsplit('.',1)[0]+'-0.jpg')
            proc.stdin.write(img.tobytes())
    finally:
        proc.stdin.close()
    assert proc.wait()==0
    print(kind,OUT,flush=True)
render(kind)
