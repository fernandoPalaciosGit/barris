import json,math,io,os,urllib.request,numpy as np,subprocess
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageDraw
from scipy import ndimage as nd
LON0=2.5604;ESC=3450
import re
MER0=float(re.search(r'MER0 = (\S+)',open('scripts/marco.mjs').read())[1])
M=1200;L=1000+2*M;N=3072
merc=lambda la:-180/math.pi*math.log(math.tan(math.pi/4+math.radians(la)/2))
def anillos(f):
  for x in json.load(open(f))['features']:
    if 'pobles' in f and x['properties']['NOM']=='Palma': continue
    for p in x['geometry']['coordinates']: yield [(((a-LON0)*ESC+M)*N/L,((merc(b)-MER0)*ESC+M)*N/L) for a,b in p[0]]
def mask(f,s=2):
  im=Image.new('L',(N*s,N*s));d=ImageDraw.Draw(im)
  for r in anillos(f): d.polygon([(x*s,y*s) for x,y in r],fill=255)
  return np.array(im.resize((N,N),Image.LANCZOS))/255.
isla=np.maximum(mask('/home/user/pobles/scripts/limites-ideib-2021.json'),0);palma=mask('scripts/limites-ideib-2021.json')
tierra=np.maximum(isla,palma)
# altitud z11
Z=11;W=2**Z*256
g=(np.arange(N)+.5)*L/N-M
px=((g/ESC+LON0+180)/360)*W;py=((g/ESC+MER0+180)/360)*W
x0,x1,y0,y1=int(px[0]//256),int(px[-1]//256),int(py[0]//256),int(py[-1]//256)
dem=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256))
def t(a):
  x,y=a;r=urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png').read()
  i=np.array(Image.open(io.BytesIO(r)).convert('RGB')).astype(float);dem[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=i[...,0]*256+i[...,1]+i[...,2]/256-32768
list(ThreadPoolExecutor(8).map(t,[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]))
yy,xx=np.meshgrid(py-y0*256-.5,px-x0*256-.5,indexing='ij')
h=np.maximum(0,nd.map_coordinates(nd.gaussian_filter(dem,.8),[yy,xx],order=1))
u=L/N*25;dy,dx=np.gradient(h,u)
s=1.6;luz=(1+dx*s*.8+dy*s*.8)/np.sqrt(1+(dx*s)**2+(dy*s)**2)
base=np.array([226,226,200.]);alto=np.array([240,238,226.])
k=np.clip(h/700,0,1)[...,None];rgb=base*(1-k)+alto*k
rgb=np.clip(rgb*np.clip(luz,.55,1.12)[...,None],0,255)
bx=np.minimum.reduce([*np.meshgrid(g+M,g+M)]+[*np.meshgrid(L-M-g,L-M-g)])
a=tierra*np.clip(bx/260,0,1)
Image.fromarray(np.dstack([rgb,a*255]).astype('uint8'),'RGBA').save('public/mapa/entorno.webp',quality=82)
d=nd.distance_transform_edt(tierra<.5)*L/N
c=np.clip(255-d*255/260,0,255);im=Image.fromarray(nd.gaussian_filter(c,1.2).astype('uint8')).resize((2048,2048),Image.LANCZOS);im.save('public/mapa/costa.webp',lossless=True)
