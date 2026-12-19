"""Rebuild our abstract public passage footprint, not a building survey. Python 3+GDAL.
Input: OSM /api/0.6/map?bbox=139.7584,35.6632,139.7632,35.6671 (2026-12-19).
Usage: /usr/bin/python3 scripts/shiodome-forum/prepare-sio.py /path/to/sio.osm
JR threshold and the long unmapped middle concourse inferred from officials' topology.
Only exact OSM centre-line anchors used here are published; no tiles/official artwork.
"""
import xml.etree.ElementTree as ET, sys,json
from pathlib import Path
from osgeo import ogr
root=ET.parse(sys.argv[1]).getroot()
nodes={int(x.get('id')):[round((float(x.get('lon'))-139.7588)*90450,2),round((35.6662-float(x.get('lat')))*111000,2)] for x in root.findall('node')}
guide=[[-8,23],[0,28]]+[nodes[k] for k in [6231298506,6232992506,6232992509,6231298503,6231298502]]+[[98,98],[137,124],[168,145],[200,165],[234,187]]+[nodes[k] for k in [6231360420,6231360421,6231360418]] # stop on PUBLIC side of validator 6231360419
city=[[137,124],[146,112],[154,115]];caretta=[[234,187],[250,164],[263,145],[274,152]]
def strip(points,half):
 l=ogr.Geometry(ogr.wkbLineString)
 for x,z in points:l.AddPoint_2D(x,z)
 return l.Buffer(half,4)
g=strip(guide[:7],3.20).Union(strip(guide[6:12],5.3)).Union(strip(guide[11:-3],5.8) if len(guide[11:-3])>1 else strip(guide[11:13],5.8)).Union(strip(guide[12:],2.3))
g=g.Union(strip(city,2.65)).Union(strip(caretta,3.55)).SimplifyPreserveTopology(.07)
# Do not extend onto the platform or behind the fare reader; model landing switch is just before it.
out=[[[[round(x,2),round(z,2)] for x,z,*_ in ring.GetPoints()] for ring in g]]
d=Path(__file__).resolve().parents[2]/'src/commerce/links/sio-floor.ts'
x=lambda v:json.dumps(v,separators=(',',':'))
d.write_text('// OSM contributors (ODbL); selected anchors + illustrated connector. See docs/stations/shiodome-forum.md.\nexport const sioFloor:number[][][][]='+x(out)+'\nexport const sioGuide:number[][]='+x(guide)+'\nexport const cityDoor:number[]='+x(city[-1])+'\nexport const carettaDoor:number[]='+x(caretta[-1])+'\n')
