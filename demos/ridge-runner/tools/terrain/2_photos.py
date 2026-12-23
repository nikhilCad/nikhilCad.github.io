import urllib.request,io,concurrent.futures as cf
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
E0,N0,KM=2623000,1148000,28000
P=9334; n=7; s=KM/n; w=P//n
P=w*n; out=Image.new('RGB',(P,P))
def get(i,j):
    b=f"{E0+i*s},{N0+KM-(j+1)*s},{E0+(i+1)*s},{N0+KM-j*s}"
    u=f"https://wms.geo.admin.ch/?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=ch.swisstopo.swissimage&STYLES=&CRS=EPSG:2056&BBOX={b}&WIDTH={w}&HEIGHT={w}&FORMAT=image/jpeg"
    for t in range(4):
        try: return i,j,Image.open(io.BytesIO(urllib.request.urlopen(u,timeout=60).read())).convert('RGB')
        except Exception as x: e=x
    raise e
with cf.ThreadPoolExecutor(4) as ex:
    for f in cf.as_completed([ex.submit(get,i,j) for i in range(n) for j in range(n)]):
        i,j,im=f.result(); out.paste(im,(i*w,j*w))
out.save('geo/img.png',compress_level=1); out.resize((1400,1400)).save('geo/img_s.jpg'); print('img',out.size)
