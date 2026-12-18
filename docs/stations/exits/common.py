import json,math,collections,re,itertools
OP={}
for p in 'G M Mb H T C Y Z N F'.split(): OP[p]='Metro'
for p in 'A I S E'.split(): OP[p]='Toei'
for p in 'J JK JC JB JA JL JJ JE JM JN JH JO JS JT JU JI JW JV JQ JG JY JD JP JX JZ JF JR'.split(): OP[p]='JR'
for p in 'DT OM IK TM SG KD MG SH TQ'.split(): OP[p]='Tokyu'
OP.update(IN='Keio',SW='Seibu',KA='Tobu',OT='Odakyu',KM='Keisei',AP='Keikyu')
LINE=dict(G='銀座線',M='丸ノ内線',Mb='丸ノ内線分岐線',H='日比谷線',T='東西線',C='千代田線',Y='有楽町線',Z='半蔵門線',N='南北線',F='副都心線',
A='浅草線',I='三田線',S='新宿線',E='大江戸線',J='山手線',JK='京浜東北線',JC='中央線快速',JB='中央・総武線各停',JA='埼京線',JL='常磐線各停',JJ='常磐線快速',JE='京葉線',JM='武蔵野線',JN='南武線',JH='横浜線',JO='横須賀・総武快速線',JS='湘南新宿ライン',JT='東海道線',JU='宇都宮・高崎線',JI='根岸線',JW='総武本線',JV='青梅・五日市線(青梅線)',JQ='鶴見線',JG='相模線',JY='八高線',JD='川越線',JP='高崎線',JX='外房線',JZ='内房線',JF='総武快速・成田線',JR='五日市線',
DT='田園都市線',OM='大井町線',IK='池上線',TM='東急多摩川線',SG='世田谷線',KD='こどもの国線',MG='目黒線',SH='東急新横浜線',TQ='東横線',IN='京王井の頭線',SW='西武多摩川線',KA='東武亀戸線',OT='小田急多摩線',KM='京成金町線',AP='京急空港線')
def complexes(root):
    r=json.load(open(f'{root}/public/data/rail.json'))
    cl=collections.defaultdict(list)
    for k,v in r.items():
        for s in v['stops']:
            cl[s['name']].append((s['code'],s['x'],s['y']))
    out=[]  # (name, codes, pts)
    for n,l in cl.items():
        groups=[]
        for c,x,y in l:
            for g in groups:
                if any(math.hypot(x-a,y-b)<3000 for _,a,b in g): g.append((c,x,y)); break
            else: groups.append([(c,x,y)])
        for g in groups:
            codes=[]
            for c,_,_ in g:
                if c not in codes: codes.append(c)
            out.append((n,codes,[(x,y) for _,x,y in g]))
    return out
def prefix(c): return re.match(r'[A-Za-z]+',c).group()
