# Cuts the five plates out of the museum photos: finds the rim, straightens the tilt, saves plates/*.webp.
# Put the photos in museum/ first, named by object number (444878.jpg and so on). The outlines go into plates.js.
import numpy as np, json
from PIL import Image, ImageDraw, ImageFilter
R='museum/'
# montage-scale guess -> cx,cy,rx,ry as fractions of the image
G={'iznik':('444878',.503,.505,.440,.460),'talavera':('5985',.5,.555,.385,.385),'rider':('447225',.497,.478,.405,.303),'delft':('208265',.53,.513,.347,.350),'roses':('6236',.505,.49,.322,.412)}
meta={}
for name,(f,cx,cy,rx,ry) in G.items():
    im=Image.open(R+f+'.jpg').convert('RGB'); s=min(1,1400/(2*rx*im.width)); 
    if s<1: im=im.resize((round(im.width*s),round(im.height*s)),Image.LANCZOS)
    w,h=im.size; a=np.asarray(im.filter(ImageFilter.GaussianBlur(1.5))).astype(float); cx*=w;cy*=h;rx*=w;ry*=h
    N=360; T=np.arange(N)*2*np.pi/N; rs=np.linspace(.9,1.09,260)
    for it in range(3):
        X=cx+np.outer(np.cos(T),rs)*rx; Y=cy+np.outer(np.sin(T),rs)*ry
        P=a[np.clip(Y.round().astype(int),0,h-1),np.clip(X.round().astype(int),0,w-1)]
        k=8; d=np.abs(P[:,2*k:]-P[:,:-2*k]).sum(2)
        d*=np.linspace(.75,1.25,d.shape[1])          # prefer the outermost edge
        # smooth path by dynamic programming round the circle
        C=-d; M=C[0].copy(); back=[]
        for t in range(1,N):
            opts=np.stack([np.roll(M,j)+abs(j)*3 for j in range(-4,5)]); b=opts.argmin(0); back.append(b); M=opts.min(0)+C[t]
        p=[int(M.argmin())]
        for b in back[::-1]: p.append((p[-1]-(int(b[p[-1]])-4))%d.shape[1])
        r=rs[np.array(p[::-1])+k]
        x=cx+np.cos(T)*r*rx; y=cy+np.sin(T)*r*ry
        # refit the ellipse
        cx,cy=x.mean(),y.mean(); rx=np.sqrt(2*((x-cx)**2).mean()); ry=np.sqrt(2*((y-cy)**2).mean())
    r=np.hypot((x-cx)/rx,(y-cy)/ry); th=np.arctan2((y-cy)/ry,(x-cx)/rx); o=np.argsort(th); r=np.interp(T-np.pi,th[o],r[o],period=2*np.pi)
    r=(np.roll(r,1)+r+np.roll(r,-1))/3*(.972 if name=="talavera" else .985)
    S=920; g=(np.arange(S)+.5)/S*2-1; gx,gy=np.meshgrid(g*1.04,g*1.04); rad=np.hypot(gx,gy); ang=np.arctan2(gy,gx)
    lim=np.interp(ang,T-np.pi,r,period=2*np.pi)*.995; q=np.minimum(1,lim/np.maximum(rad,1e-6))   # outside the rim, carry the rim colour outwards
    sx=cx+gx*q*rx; sy=cy+gy*q*ry
    src=np.asarray(im).astype(float); x0=np.clip(np.floor(sx).astype(int),0,w-2); y0=np.clip(np.floor(sy).astype(int),0,h-2); fx=(sx-x0)[...,None]; fy=(sy-y0)[...,None]
    out=(src[y0,x0]*(1-fx)+src[y0,x0+1]*fx)*(1-fy)+(src[y0+1,x0]*(1-fx)+src[y0+1,x0+1]*fx)*fy
    I=Image.fromarray(out.clip(0,255).astype('uint8')); I.save(f'plates/{name}.webp',quality=84,method=6)
    rim=(r[::3]/1.04).round(4).tolist(); meta[name]=rim
    V=I.copy(); m=Image.new('L',I.size,0); ImageDraw.Draw(m).polygon([(S/2+S/2*v*np.cos(-np.pi+i*2*np.pi/120),S/2+S/2*v*np.sin(-np.pi+i*2*np.pi/120)) for i,v in enumerate(rim)],fill=255)
    B=Image.new('RGB',I.size,(143,45,34)); B.paste(V,(0,0),m); B.resize((460,460)).save(f'/tmp/p_{name}.png')
json.dump(meta,open('/tmp/rims.json','w'))
