import os,re,math,urllib.request,urllib.parse,json,shapely,time
from shapely.geometry import shape,box
from concurrent.futures import ThreadPoolExecutor
LON0,MER0,E=2.5604,-43.270033550,3450;R=6378137*math.pi/180;C=24
F=json.load(open('/mnt/project-files/app-palma/limites/barriadas.geojson'))['features']
m=lambda la:-180/math.pi*math.log(math.tan(math.pi/4+math.radians(la)/2))
import numpy as np
U=shapely.union_all([shapely.make_valid(shapely.transform(shape(f['geometry']),lambda a:np.c_[(a[:,0]-LON0)*E,(-180/np.pi*np.log(np.tan(np.pi/4+np.radians(a[:,1])/2))-MER0)*E])) for f in F])
K=[(c,f) for f in range(30) for c in range(42) if U.intersects(box(c*C,f*C,c*C+C,f*C+C))]
os.makedirs('/home/user/datos/orto',exist_ok=True)
S='https://ideib.caib.es/geoserveis/rest/services/imatges/PNOA_2024_BAL_22_25cm/ImageServer/exportImage?'
def t(k):
  c,f=k;o=f'/home/user/datos/orto/{c}-{f}.jpg'
  if os.path.exists(o): return
  b=[(c*C/E+LON0)*R,-((f*C+C)/E+MER0)*R,((c*C+C)/E+LON0)*R,-(f*C/E+MER0)*R]
  q=urllib.parse.urlencode(dict(f='image',bbox=','.join(map(str,b)),bboxSR=3857,imageSR=3857,size='1200,1200',format='jpg'))
  for i in range(4):
    try:
      x=urllib.request.urlopen(S+q,timeout=60).read()
      if x[:2]!=b'\xff\xd8': raise Exception(x[:100])
      open(o,'wb').write(x);return
    except Exception as e: err=e;time.sleep(2)
  print(k,err)
print(len(K));list(ThreadPoolExecutor(5).map(t,K));print(len(os.listdir('/home/user/datos/orto')))
