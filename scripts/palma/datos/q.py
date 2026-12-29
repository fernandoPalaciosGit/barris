import os,time,sys,urllib.parse as u
import pyarrow.fs as fs, pyarrow.dataset as ds, pyarrow.compute as pc, pyarrow.parquet as pq
fs.initialize_s3(log_level=fs.S3LogLevel.Off) if False else None
import collections, shapely
p=os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')
s3=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=p,tls_ca_file_path=os.path.expanduser('~/.ccr/ca-bundle.crt'))
R="overturemaps-us-west-2/release/2026-12-16.0"
def t(n,theme,typ,cols):
  s=time.time();d=ds.dataset(f"{R}/theme={theme}/type={typ}/",filesystem=s3)
  f=lambda a,b:pc.field('bbox',a)
  e=(pc.field('bbox','xmin')<2.86)&(pc.field('bbox','xmax')>2.53)&(pc.field('bbox','ymin')<39.68)&(pc.field('bbox','ymax')>39.46)
  tb=d.to_table(columns=[c for c in cols if c in d.schema.names]+['geometry','sources'],filter=e);pq.write_table(tb,n+'.parquet');print(n,tb.num_rows,round(time.time()-s),flush=True);return tb
if __name__=='__main__':
  a=t('areas','divisions','division_area',['id','division_id','names','subtype','class'])
  b=t('divs','divisions','division',['id','names','subtype','class','parent_division_id'])
  for x in (a,b):
    print(collections.Counter((r['subtype'],r['class']) for r in x.to_pylist()))
  for r in a.to_pylist():
    if r['subtype'] not in('country','region'): print(r['names']['primary'],r['subtype'],r['sources'][0]['dataset'],r['sources'][0]['record_id'],end=' | ')
