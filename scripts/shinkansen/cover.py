"""Match MLIT high-speed alignment to independent GSI railway structure evidence.
GSI z14 reports JR, without a persistent Shinkansen-only route ID; require
a close directional match and near-neighbour agreement, flag unresolved samples.
JR ordinary formation is NOT equivalent to proof of a level crossing.
"""
import argparse, importlib.util, json, pathlib
ROOT=pathlib.Path(__file__).resolve().parents[2]
sp=importlib.util.spec_from_file_location('gsi',ROOT/'scripts/track-structures/import_gsi.py')
gsi=importlib.util.module_from_spec(sp);sp.loader.exec_module(gsi)
def consensus(candidates,code):
    jr={k:v for k,v in candidates.items() if k[1] in ('JR','新幹線')}
    if not jr or min(jr.values())>6:return 'unknown'
    kinds={kind for (kind,rt),d in candidates.items() if d<=min(jr.values())+5}
    return next(iter(kinds)) if len(kinds)==1 else 'underground' if kinds<={'underground','tunnel'} else 'unknown'
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('cache',type=pathlib.Path);args=parser.parse_args()
    geo=json.loads((ROOT/'src/shinkansen/alignment.ts').read_text().split('>=',1)[1])
    tr={k:[dict(path=v['points'],stops=[{'d':v['points'][-1][2]}])] for k,v in geo.items()}
    gsi.classify=consensus
    etag,files=gsi.fetch_tiles(gsi.tiles_for(tr),args.cache)
    grid=gsi.index_tiles(files);runs={k:gsi.runs(v[0],k,grid) for k,v in tr.items()}
    if any(not any(kind!='unknown' for _,kind in vals) for vals in runs.values()):raise ValueError('No reliable matches')
    for key,rs in runs.items():
        # Short isolated classifications amid unmapped/parallel lines are not a
        # reliable portal. Cover safety: no invented grade classifications.
        merged=[]
        for i,(d,k) in enumerate(rs):
            end=rs[i+1][0] if i+1<len(rs) else tr[key][0]['stops'][0]['d']
            if end-d<72:k='unknown'
            if not merged or merged[-1][1]!=k:merged.append([d,k])
        runs[key]=merged
    out=ROOT/'src/shinkansen/cover.ts'
    out.write_text('// GSI RailCL spatial consensus, sampled 12m; '+etag+'\nimport type {StructureRun} from "../trackStructures.ts"\nexport const cover:Record<string,StructureRun[]>='+json.dumps(runs,separators=(',',':'))+'\n')

