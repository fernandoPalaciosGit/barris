import json,glob,os
d=json.load(open('/mnt/project-files/app-palma/limites/barriadas.geojson'))
ids=sorted(os.path.basename(p)[:-5] for p in glob.glob('paquetes/textos/original/visitas/*.json'))
f=[{'type':'Feature','properties':{'ID':ids[i],'NOM':x['properties']['nombre']},'geometry':x['geometry'] if x['geometry']['type']=='MultiPolygon' else {'type':'MultiPolygon','coordinates':[x['geometry']['coordinates']]}} for i,x in enumerate(d['features'])]
json.dump({'type':'FeatureCollection','features':f},open('/tmp/barrios.json','w'))
