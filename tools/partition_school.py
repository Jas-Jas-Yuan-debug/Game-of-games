"""Run once on a fresh Hogwarts web export. Keep original Draco streams and textures."""
from pathlib import Path
from struct import pack, unpack_from
import gzip
import json
import re

base = Path(__file__).resolve().parents[1] / 'games/hogwarts'
index = base / 'web-models.js'
source = index.read_text()
manifest = re.search(r'Object.entries\((\{.*?\})\).map', source)
sizes = json.loads(manifest[1])

def read(name):
    return gzip.decompress((base/'assets'/(name+'.pack')).read_bytes())

def write(name, data):
    (base/'assets'/(name+'.pack')).write_bytes(gzip.compress(data, compresslevel=8, mtime=0))
    if name.endswith(('.glb','.json')):
        sizes['assets/'+name] = len(data)

def encode(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',',':')).encode()

def pad(data, byte):
    return data + byte * (-len(data) % 4)

def subset(raw, keep, target):
    size = unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:20+size])
    binary = raw[28+size:]
    assert len(doc['scenes']) == 1 and all('children' not in n for n in doc['nodes'])
    assert not any(k in doc for k in ['animations','skins','cameras'])
    # Retain only dependencies reachable from this zone. Remap all indices
    # including external shared texture buffers and Draco buffer views.
    maps = {}
    def retain(key, refs):
        ids = sorted({obj[k] for obj,k in refs})
        table = maps[key] = {old:i for i,old in enumerate(ids)}
        doc[key] = [doc[key][i] for i in ids]
        for obj,k in refs:
            obj[k] = table[obj[k]]

    doc['nodes'] = [doc['nodes'][i] for i in doc['scenes'][0]['nodes'] if keep(doc['nodes'][i])]
    assert doc['nodes']
    doc['scenes'][0]['nodes'] = list(range(len(doc['nodes'])))
    retain('meshes', [(n,'mesh') for n in doc['nodes']])
    ps = [p for m in doc['meshes'] for p in m['primitives']]
    retain('accessors', [(p,'indices') for p in ps]+[(p['attributes'],k) for p in ps for k in p['attributes']])
    retain('materials', [(p,'material') for p in ps])
    def textures(obj):
        for k,v in obj.items():
            if isinstance(v,dict):
                if k.endswith('Texture'):
                    yield v,'index'
                else:
                    yield from textures(v)
    retain('textures', [ref for mat in doc['materials'] for ref in textures(mat)])
    retain('images', [(t,'source') for t in doc['textures']])
    views = [(i,'bufferView') for i in doc['images']+doc['accessors'] if 'bufferView' in i]
    views += [(p['extensions']['KHR_draco_mesh_compression'],'bufferView') for p in ps]
    retain('bufferViews',views)
    retain('buffers',[(v,'buffer') for v in doc['bufferViews']])
    assert maps['buffers'][0]==0
    data=bytearray()
    for v in doc['bufferViews']:
        if v['buffer'] != 0:
            continue
        start=v.get('byteOffset',0)
        v['byteOffset']=len(data)
        block=binary[start:start+v['byteLength']]
        assert len(block)==v['byteLength']
        data.extend(pad(block,b'\0'))
    doc['buffers'][0]['byteLength']=len(data)
    meta=pad(encode(doc),b' ')
    header=pack('<4sIII4s',b'glTF',2,28+len(meta)+len(data),len(meta),b'JSON')
    write(target,header+meta+pack('<I4s',len(data),b'BIN\0')+data)
    return maps['meshes']

def main():
    rooms=read('school/rooms.glb')
    if 'assets/school/room-charms.glb' in sizes:
        raise SystemExit('Use a fresh export, already partitioned')
    for room in ('charms','potions','herbology','exterior'):
        mapping=subset(rooms,lambda n:n['extras']['schoolRoom']==room,
                       'school/rooms.glb' if room=='exterior' else f'school/room-{room}.glb')
    replaced=set(json.loads(read('paths/paths.json'))['replaces'])|{f'Herb beds {i}' for i in range(1,4)}
    castle=subset(read('hogwarts.glb'),lambda n:n['name'] not in replaced,'hogwarts.glb')
    # Adjust the distance-mesh lookup to the surviving exterior mesh indices.
    lod=json.loads(read('detail/lod.json'))
    records=[]
    for r in lod['records']:
        table={'hogwarts.glb':castle,'school/rooms.glb':mapping}.get(r['asset'])
        if table is not None:
            if r['mesh'] not in table:
                continue
            r['mesh']=table[r['mesh']]
        records.append(r)
    lod['records']=records
    write('detail/lod.json',encode(lod))
    world=json.loads(read('world.json'))
    old=read('surfaces.bin')
    buf=bytearray()
    world['colliders']=[x for x in world['colliders'] if x['name'] not in replaced]
    for x in world['colliders']:
        start=x['offset']
        x['offset']=len(buf)
        buf.extend(old[start:start+12*(x['vertices']+x['triangles'])])
    write('world.json',encode(world))
    write('surfaces.bin',buf)
    index.write_text(source[:manifest.start(1)]+json.dumps(sizes,sort_keys=True)+source[manifest.end(1):])

if __name__=='__main__':
    main()
