"""Cuts 32 x 32 sharp photo tiles: the relit base colour plus the fine detail of the 1.5 m photos."""
import sys,os,numpy as np
from multiprocessing import Pool
from PIL import Image
from scipy import ndimage as nd
Image.MAX_IMAGE_PIXELS=None
OUT=sys.argv[1]+'/fine/'; N=16384; P=2731; T=512; M=16
def load(k):
    i,j=k; a=np.asarray(Image.open(f'geo/hi/{i}_{j}.jpg').convert('RGB'),np.float32)/255
    return k,((a**2.2)@np.array([.2126,.7152,.0722],np.float32)).astype(np.float16)
def detail(y0,x0,h,w):
    L=LUM[y0:y0+h,x0:x0+w].astype(np.float32)+.012
    return np.log(L)-np.log(nd.gaussian_filter(L,1.7))
def ramp(o,n):
    t=np.clip(np.arange(o,o+n)/P,0,1).astype(np.float32); return t*t*(3-2*t)
def row(r):
    y=r*T; n=0
    for c in range(N//T):
        x=c*T; d=0; wy=ramp(y,T)[:,None]; wx=ramp(x,T)[None]
        for oy,ky in ((0,wy),(N,1-wy)):
            for ox,kx in ((0,wx),(N,1-wx)):
                k=ky*kx
                if k.max()<=0: continue
                ay,ax=y+oy,x+ox; py,px=min(M,ay),min(M,ax)
                d=d+k*detail(ay-py,ax-px,T+py+M,T+px+M)[py:py+T,px:px+T]
        b=BASE.resize((T,T),Image.BICUBIC,box=(x/2,y/2,(x+T)/2,(y+T)/2))
        lin=(np.asarray(b,np.float32)/255)**2.2*np.exp(np.clip(d*1.1,-1,.9))[...,None]
        f=f'{OUT}{c}_{r}.jpg'
        Image.fromarray((np.clip(lin,0,1)**(1/2.2)*255+.5).astype(np.uint8)).save(f,quality=80,optimize=True); n+=os.path.getsize(f)
    return n
def init():
    global LUM,BASE
    LUM=np.load('geo/lum.npy',mmap_mode='r'); BASE=Image.open(sys.argv[1]+'/albedo.jpg').convert('RGB'); BASE.load()
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True)
    A=np.lib.format.open_memmap('geo/lum.npy','w+',np.float16,(20480,20480))
    with Pool(5) as p:
        for (i,j),a in p.imap_unordered(load,[(i,j) for i in range(10) for j in range(10)]): A[j*2048:(j+1)*2048,i*2048:(i+1)*2048]=a
    A.flush()
    with Pool(5,init) as p: print('MB',sum(p.map(row,range(N//T),chunksize=1))/1e6)
