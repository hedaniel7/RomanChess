# kleiner GLB-Schreiber: Netz, optional Skelett; Texturen als WebP eingebettet
import json, struct, numpy as np
class Glb:
    def __init__(s): s.bin=b''; s.j={'asset':{'version':'2.0','generator':'romanchess'},'accessors':[],'bufferViews':[],'buffers':[],'nodes':[],'meshes':[],'materials':[],'textures':[],'images':[],'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}],'scenes':[{'nodes':[]}],'scene':0}
    def view(s,b,target=None):
        s.bin+=b'\0'*(-len(s.bin)%4); v={'buffer':0,'byteOffset':len(s.bin),'byteLength':len(b)}; 
        if target: v['target']=target
        s.bin+=b; s.j['bufferViews'].append(v); return len(s.j['bufferViews'])-1
    def acc(s,a,typ,target=None,norm=False):
        ct={'float32':5126,'uint16':5123,'uint32':5125,'uint8':5121,'int16':5122,'int8':5120}[a.dtype.name]; v=s.view(a.tobytes(),target); d={'bufferView':v,'componentType':ct,'count':len(a),'type':typ}
        if norm: d['normalized']=True
        if typ=='VEC3' and a.dtype==np.float32: d['min']=a.min(0).tolist(); d['max']=a.max(0).tolist()
        s.j['accessors'].append(d); return len(s.j['accessors'])-1
    def tex(s,path,mime='image/webp'):
        s.j['images'].append({'bufferView':s.view(open(path,'rb').read()),'mimeType':mime}); s.j['textures'].append({'sampler':0,'source':len(s.j['images'])-1} if mime!='image/webp' else {'sampler':0,'extensions':{'EXT_texture_webp':{'source':len(s.j['images'])-1}}}); 
        if mime=='image/webp': s.j.setdefault('extensionsUsed',['EXT_texture_webp']); s.j.setdefault('extensionsRequired',['EXT_texture_webp'])
        return len(s.j['textures'])-1
    def save(s,p):
        s.bin+=b'\0'*(-len(s.bin)%4); s.j['buffers']=[{'byteLength':len(s.bin)}]; j=json.dumps({k:v for k,v in s.j.items() if v!=[]},separators=(',',':')).encode(); j+=b' '*(-len(j)%4)
        open(p,'wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(s.bin))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(s.bin),0x004E4942)+s.bin)
def yup(v): return np.stack([v[:,0],v[:,2],-v[:,1]],1) # Blender z-oben, schaut −y → y-oben, schaut +z
