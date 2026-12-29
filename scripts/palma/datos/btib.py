import json,os,urllib.request,urllib.parse,time,math,sys
from concurrent.futures import ThreadPoolExecutor
LON0,MER0,E=2.5604,-43.270033550,3450
lat=lambda z:math.degrees(2*math.atan(math.exp(-(z/E+MER0)*math.pi/180)))-90
S='https://ideib.caib.es/geoserveis/rest/services/public/2021BTIB5000/MapServer/'
C={10:'TIPO_1999',11:'CLASE,NCARRILES,SITUACION_,FIRME,NOMBRE',13:'ESTADOFIS',15:'NOMBRE_OG',18:'CATE_0012B,NOMBRE_OG',19:'NOMBRE_OG,NOMBRE',21:'NOMBRE_OG',22:'NOMBRE_OG,NOMBRE',24:'NOMBRE_OG,NOMBRE',26:'TIPO_1999',20:'NOMBRE_OG'}
B=72;os.makedirs('btib',exist_ok=True)
ks=sorted({(int(f.split('-')[0])*24//B,int(f[:-4].split('-')[1])*24//B) for f in os.listdir('orto')})
def t(a):
  n,(c,f)=a;fs=[];off=0
  while True:
    q=dict(f='json',where='1=1',geometry=f'{c*B/E+LON0},{lat(f*B+B)},{(c*B+B)/E+LON0},{lat(f*B)}',geometryType='esriGeometryEnvelope',inSR=4326,outSR=4326,geometryPrecision=6,maxAllowableOffset=0.000002,outFields='OBJECTID,'+C[n],resultOffset=off)
    for i in range(4):
      try:
        d=json.load(urllib.request.urlopen(S+f'{n}/query?'+urllib.parse.urlencode(q),timeout=60))
        if 'error' in d: raise Exception(d['error'])
        break
      except Exception as e:
        err=e;time.sleep(1.5)
    else: print('FALLO',n,c,f,err);return n,[]
    fs+=d['features'];off+=len(d['features'])
    if not d.get('exceededTransferLimit'): return n,fs
T=time.time();por={n:{} for n in C}
for n,fs in ThreadPoolExecutor(10).map(t,[(n,k) for n in C for k in ks]):
  for x in fs:
    if x.get('geometry'): por[n][x['attributes']['OBJECTID']]=x
for n,v in por.items(): json.dump(list(v.values()),open(f'btib/{n}.json','w'));print(n,len(v))
print(round(time.time()-T))
