import json,urllib.request,re,sys,concurrent.futures as cf,numpy as np,rasterio,os
from rasterio.enums import Resampling
E0,N0,KM=2623,1148,28
url="https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissalti3d/items?bbox=7.70,46.47,8.13,46.76&limit=100"
best={}
while url:
    d=json.load(urllib.request.urlopen(url,timeout=40))
    for f in d['features']:
        m=re.match(r'swissalti3d_(\d+)_(\d+)-(\d+)',f['id']); y,e,n=map(int,m.groups())
        if not(E0<=e<E0+KM and N0<=n<N0+KM): continue
        for k,a in f['assets'].items():
            if re.search(r'_2_2056_5728\.tif$',k) and y>best.get((e,n),(0,))[0]: best[e,n]=(y,a['href'])
    url=next((l['href'] for l in d['links'] if l['rel']=='next'),None)
print('tiles',len(best),flush=True)
R=250 # 4 m
H=np.full((KM*R,KM*R),np.nan,np.float32)
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_MAX_RETRY='4',GDAL_HTTP_RETRY_DELAY='1')
def get(k):
    with rasterio.open('/vsicurl/'+best[k][1]) as r: return k,r.read(1,out_shape=(R,R),resampling=Resampling.average)
bad=0
with cf.ThreadPoolExecutor(12) as ex:
    for f in cf.as_completed([ex.submit(get,k) for k in best]):
        try: (e,n),a=f.result()
        except Exception as x: bad+=1; print(x); continue
        r=(KM-1-(n-N0))*R; c=(e-E0)*R; H[r:r+R,c:c+R]=a
np.save('geo/dem.npy',H); print('done bad',bad,'nan',np.isnan(H).mean(),np.nanmin(H),np.nanmax(H))
