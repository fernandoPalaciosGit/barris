import sys;sys.path.insert(0,'.')
from q import t
import collections
C=['id','names','subtype','class','height','min_height','num_floors','roof_shape','roof_height','roof_color','roof_material','roof_direction','roof_orientation','facade_color','building_id','has_parts','level','surface','source_tags','width_rules','road_surface','level_rules','road_flags','is_intermittent','is_salt','version','is_underground']
for n,th,ty in [('partes','buildings','building_part'),('infra','base','infrastructure'),('tierra','base','land'),('usos','base','land_use'),('agua','base','water'),('calles','transportation','segment'),('edificios','buildings','building')]:
  b=t(n,th,ty,C)
  print(b.schema.names); r=b.to_pylist()
  if n!='edificios': print(collections.Counter((x.get('subtype'),x.get('class')) for x in r).most_common(45))
  if 'roof_shape' in b.schema.names: print(collections.Counter(x['roof_shape'] for x in r))
