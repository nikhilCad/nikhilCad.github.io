"""Turns swisstopo elevation and aerial photos into a wrapping game tile."""
import numpy as np, gzip, sys, os
from PIL import Image
from scipy import ndimage as nd
Image.MAX_IMAGE_PIXELS=None
OUT=sys.argv[1]; os.makedirs(OUT,exist_ok=True)
TILE=24000; EXT=28000; PAD=EXT-TILE; OFF=415.0; WATER=150.0
def wrap(a,n):
    # Cross-fades the 4 km margin with the opposite side, so the tile repeats.
    p=round(n*PAD/TILE); a=a[:n+p,:n+p]
    w=np.linspace(0,1,p,dtype=np.float32); w=w*w*(3-2*w)
    w=w.reshape(-1,1,*([1]*(a.ndim-2)))
    a[:p]=a[:p]*w+a[n:n+p]*(1-w); a=a[:n]
    w=w.reshape(1,-1,*([1]*(a.ndim-2)))
    a[:,:p]=a[:,:p]*w+a[:,n:n+p]*(1-w); return a[:,:n].copy()
dem=np.load('geo/dem.npy')-OFF
N=4096; full=4776; EXT=full*TILE/N; PAD=EXT-TILE
idx=(np.arange(full)+.5)*EXT/full/4-.5
h=nd.map_coordinates(dem,np.meshgrid(idx,idx,indexing='ij'),order=1,mode='nearest').astype(np.float32)
flat=nd.uniform_filter(np.hypot(*np.gradient(h)),5)<0.03
lake=(flat&(h<152)); lab,k=nd.label(lake); sz=np.bincount(lab.ravel()); big=np.isin(lab,[i for i in range(1,k+1) if sz[i]>4000])
big=nd.binary_dilation(big,iterations=2)&(h<151)
d=nd.distance_transform_edt(big)*EXT/full
h=np.where(big,np.minimum(h,WATER-0.5-np.minimum(d*0.35,60)),np.maximum(h,WATER+1.2))
print('lake',big.mean(),'range',h.min(),h.max())
rgb=np.asarray(Image.open('geo/img.png').resize((2*full,2*full),Image.LANCZOS,box=(0,0,9331*EXT/28000,9331*EXT/28000))).astype(np.float32)/255
lin=rgb**2.2
# Remove the sunlight that is baked into the photos: fit luminance per block to the hill shading.
s=4; hs=nd.zoom(h,1/s,order=1); cell=EXT/hs.shape[0]
gy,gx=np.gradient(nd.gaussian_filter(hs,0.7),cell); inv=1/np.sqrt(gx*gx+gy*gy+1)
L=lin@np.array([.2126,.7152,.0722],np.float32); f=L.shape[0]//hs.shape[0]; m=hs.shape[0]
Ls=L[:m*f,:m*f].reshape(m,f,m,f).mean((1,3))
def lit(az,el):
    sx,sy,sz_=np.cos(el)*np.sin(az),-np.cos(el)*np.cos(az),np.sin(el)
    ndl=np.clip((-gx*sx-gy*sy+sz_)*inv,0,1)
    sh=np.ones_like(hs); t=1.0; tan=np.tan(el)
    yy,xx=np.mgrid[0:m,0:m].astype(np.float32)
    while t<130:
        o=nd.shift(hs,(-(sy/np.cos(el))*t,-(sx/np.cos(el))*t),order=1,mode='nearest')
        sh=np.minimum(sh,np.clip(.5+(hs+t*cell*tan-o)/(t*cell*.06+8),0,1)); t+=1+t*.06
    return ndl*sh
best=None; B=8; bs=m//B
cand=[(np.radians(a),np.radians(e)) for a in (110,130,150,170,190,210) for e in (38,50)]
corr=np.ones_like(hs); score=np.full((B,B),-9.); aa=np.zeros((B,B)); lits=[lit(*c) for c in cand]
lowL=nd.gaussian_filter(Ls,40)
for ci,l in enumerate(lits):
    for j in range(B):
        for i in range(B):
            q=(slice(j*bs,(j+1)*bs),slice(i*bs,(i+1)*bs))
            y=np.log(Ls[q]+.004).ravel(); ok=~big[::s,::s][:m,:m][q].ravel(); 
            if ok.sum()<500: continue
            r=np.corrcoef(y[ok],np.log(l[q].ravel()[ok]+.25))[0,1]
            if r>score[j,i]: score[j,i]=r; aa[j,i]=ci
print(np.round(score,2)); print(aa.astype(int))
W=np.zeros_like(hs); acc=np.zeros_like(hs)
sel=nd.zoom(aa,m/B,order=0)[:m,:m]
for ci,l in enumerate(lits):
    w=nd.gaussian_filter((sel==ci).astype(np.float32),25); acc+=w*l; W+=w
lt=acc/np.maximum(W,1e-4)
gain=np.clip(0.80/(lt+.22),.62,2.6); gain=np.where(big[::s,::s][:m,:m],1,gain)
gain=nd.gaussian_filter(gain,.6)
G=nd.zoom(gain,lin.shape[0]/m,order=1)[:lin.shape[0],:lin.shape[1]]
snowy=np.clip((L-.35)/.3,0,1)
G=1+(G-1)*(1-.45*snowy)
lin=np.clip(lin*G[...,None],0,1)
# Shadowed ground in the photos is blue; pull it back to neutral.
k=np.clip(G-1.15,0,1)[...,None]*.5; g=lin@np.array([.3,.5,.2],np.float32)
lin[...,2:]=lin[...,2:]*(1-k*.35); lin[...,:1]*=1+k*.12
L=lin@np.array([.2126,.7152,.0722],np.float32)
# Forest: dark, green and textured
hsv_g=(lin[...,1]-np.maximum(lin[...,0],lin[...,2]))/(L+.01)
Lb=nd.uniform_filter(L,5); tx=np.sqrt(np.maximum(nd.uniform_filter(L*L,5)-Lb*Lb,0))/(Lb+.01)
H2=nd.zoom(h,2,order=1)[:lin.shape[0],:lin.shape[1]]
forest=np.clip((.115-Lb)/.05,0,1)*np.clip((nd.uniform_filter(hsv_g,5)-.03)/.12,0,1)*np.clip((1650-H2)/150,0,1)*(H2>152)
forest=nd.gaussian_filter(forest,1.2)
snow=np.clip((L-.42)/.2,0,1)*np.clip(1-(lin.max(-1)-lin.min(-1))/(lin.max(-1)+.01)/.28,0,1)*np.clip((H2-1300)/300,0,1)
# In the seam, lake colour may only survive where the blended ground is still under water.
wet=lambda z: np.repeat(np.repeat(z,2,0),2,1)
hb=wrap(h.copy(),N)
def wrapc(c):
    n=2*N; p=2*(full-N); c=c.copy(); lk=nd.binary_dilation(wet(h<WATER),iterations=14); end=wet(hb<WATER)
    w=np.linspace(0,1,p,dtype=np.float32); w=w*w*(3-2*w)
    def mixd(a,la,b,lb,e,w):
        ka=w*(la==e)+1e-5*w; kb=(1-w)*(lb==e)+1e-5*(1-w); k=(ka/(ka+kb))
        return a*k[...,None]+b*(1-k[...,None]), np.where(k>.5,la,lb)
    e=np.zeros((n,n+p),bool); e[:,:n]=end; e[:,n:]=end[:,:p]
    c[:p],lk[:p]=mixd(c[:p],lk[:p],c[n:n+p],lk[n:n+p],e[:p],w[:,None]*np.ones((1,n+p),np.float32))
    c=c[:n]; lk=lk[:n]
    c[:,:p],_=mixd(c[:,:p],lk[:,:p],c[:,n:n+p],lk[:,n:n+p],end[:,:p],w[None,:]*np.ones((n,1),np.float32))
    return c[:,:n].copy()
lin=wrapc(lin); a=(np.clip(lin,0,1)**(1/2.2)*255+.5).astype(np.uint8)
Image.fromarray(a).save(OUT+'/albedo.jpg',quality=88,subsampling=0)
Image.fromarray(a).resize((1400,1400),Image.LANCZOS).save('geo/albedo_s.jpg')
f=wrap(forest,2*N).reshape(N,2,N,2).mean((1,3)); sn=wrap((snow*(H2>152)).astype(np.float32),2*N).reshape(N,2,N,2).mean((1,3))
m2=np.stack([f,sn,np.zeros_like(f)],-1).reshape(N//2,2,N//2,2,3).mean((1,3))
Image.fromarray((np.clip(m2,0,1)*255).astype(np.uint8)).save(OUT+'/masks.png'); Image.fromarray((np.clip(m2,0,1)*255).astype(np.uint8)).resize((1000,1000)).save('geo/masks_s.jpg')
h=wrap(h,N); q=np.round(h*10).astype(np.int32)
dl=np.diff(q,axis=1,prepend=0); dl[:,0]=np.diff(q[:,0],prepend=0); assert abs(dl).max()<32768,abs(dl).max(); z=((dl<<1)^(dl>>31)).astype(np.uint16)
b=np.concatenate([(z&255).astype(np.uint8).ravel(),(z>>8).astype(np.uint8).ravel()]).tobytes()
open(OUT+'/height.bin','wb').write(gzip.compress(b,9)); print({x:os.path.getsize(OUT+'/'+x)//1000 for x in os.listdir(OUT)}, h.min(),h.max())
