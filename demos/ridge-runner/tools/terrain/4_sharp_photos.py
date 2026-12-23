"""Fetches the aerial photo in 3 km squares at about 1.5 m per pixel."""
import urllib.request,os,concurrent.futures as cf
E0,N1=2623000,1176000
def get(i,j):
    f=f'geo/hi/{i}_{j}.jpg'
    if os.path.exists(f): return
    b=f"{E0+i*3000},{N1-(j+1)*3000},{E0+(i+1)*3000},{N1-j*3000}"
    u=f"https://wms.geo.admin.ch/?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=ch.swisstopo.swissimage&STYLES=&CRS=EPSG:2056&BBOX={b}&WIDTH=2048&HEIGHT=2048&FORMAT=image/jpeg"
    for t in range(4):
        try:
            d=urllib.request.urlopen(u,timeout=60).read()
            if d[:2]!=b'\xff\xd8': raise ValueError(d[:200])
            open(f,'wb').write(d); return
        except Exception as x: e=x
    print(i,j,e)
with cf.ThreadPoolExecutor(5) as ex: list(ex.map(lambda k:get(*k),[(i,j) for j in range(10) for i in range(10)]))
print('done',len(os.listdir('geo/hi')))
