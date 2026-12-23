"""AC3D and FlightGear model tree reader, in body axes x aft, y right, z up."""
import os, re, shlex
import xml.etree.ElementTree as ET
from mathutils import Matrix, Vector
from math import radians
ROOT = os.environ["F16_SRC"].rstrip("/") + "/"
AXES = Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))
def load_ac(path):
    L = open(path, encoding='latin1').read().split('\n'); i = 0; mats = []; out = []
    def obj(i, parent):
        name=''; tex=None; M=Matrix(); loc=Vector(); rot=None; verts=[]; surfs=[]; crease=61.0; rep=(1,1); off=(0,0); sub=0
        while True:
            s=L[i].split(None,1); i+=1
            if not s: continue
            k=s[0]; r=s[1].strip() if len(s)>1 else ''
            if k=='name': name=r.strip('"')
            elif k=='data': n=int(r); got=0
            if k=='data':
                while got<n: got+=len(L[i])+1; i+=1
            elif k=='texture': tex=shlex.split(r)[0]
            elif k=='texrep': rep=tuple(map(float,r.split()))
            elif k=='texoff': off=tuple(map(float,r.split()))
            elif k=='rot':
                a=list(map(float,r.split())); rot=Matrix(((a[0],a[3],a[6]),(a[1],a[4],a[7]),(a[2],a[5],a[8]))).to_4x4()
            elif k=='loc': loc=Vector(map(float,r.split()))
            elif k=='crease': crease=float(r)
            elif k=='numvert':
                for _ in range(int(r)): verts.append(tuple(map(float,L[i].split()[:3]))); i+=1
            elif k=='numsurf':
                for _ in range(int(r)):
                    fl=int(L[i].split()[1],16); i+=1; m=0
                    while True:
                        q=L[i].split(); i+=1
                        if q[0]=='mat': m=int(q[1])
                        elif q[0]=='refs':
                            n=int(q[1]); rf=[]
                            for _ in range(n):
                                a=L[i].split(); i+=1; rf.append((int(a[0]),float(a[1])*rep[0]+off[0],float(a[2])*rep[1]+off[1]))
                            surfs.append((fl,m,rf)); break
            elif k=='kids':
                M=parent@Matrix.Translation(loc)@(rot or Matrix())
                if surfs: out.append(dict(name=name,tex=tex,M=M,verts=verts,surfs=surfs,crease=crease))
                for _ in range(int(r)):
                    while i<len(L) and not L[i].startswith('OBJECT'): i+=1
                    if i>=len(L): return i
                    i=obj(i+1,M)
                return i
    while i<len(L):
        if L[i].startswith('MATERIAL'):
            t=shlex.split(L[i]); g=lambda k,n: tuple(map(float,t[t.index(k)+1:t.index(k)+1+n]))
            mats.append(dict(name=t[1],rgb=g('rgb',3),emis=g('emis',3),spec=g('spec',3),shi=g('shi',1)[0],trans=g('trans',1)[0])); i+=1
        elif L[i].startswith('OBJECT'): i=obj(i+1,Matrix())
        else: i+=1
    return mats,out
def offs(o):
    if o is None: return Matrix()
    f=lambda k: float((o.findtext(k) or '0').strip() or 0)
    R=Matrix.Rotation(radians(f('heading-deg')),4,'Z')@Matrix.Rotation(radians(f('roll-deg')),4,'X')@Matrix.Rotation(radians(f('pitch-deg')),4,'Y')
    return Matrix.Translation((f('x-m'),f('y-m'),f('z-m')))@R
PROPS={'sim/variant-id':5,'sim/multiplay/generic/int[9]':5,'sim/current-view/internal':1,'sim/variant-engine':0,
       'sim/model/f16/instrumentation/nav-development-stage':'advanced','f16/avionics/hsi-cdi-invalid':0,'systems/static/serviceable':1,
       'systems/pitot/serviceable':1,'f16/avionics/hsi-show-bearing':1,'controls/armament/ecm-enabled':0,'f16/avionics/power-ufc-warm':1,'f16/avionics/power-mfd':1}
def prop(name):
    k=name.strip().lstrip('/')
    if k in PROPS: return PROPS[k]
    if '/elec/bus/' in k or 'volts' in k: return 115
    return 0
def test(c):
    '''Evaluates a FlightGear condition for a powered Block 50 jet in level flight.'''
    def val(e):
        v=[ (prop(x.text) if x.tag=='property' else x.text) for x in e if x.tag in('property','value')]
        try: return [float({'true':1,'false':0}.get(str(x).strip(),x)) for x in v]
        except ValueError: return [str(x).strip() for x in v]
    def one(e):
        if e.tag=='property': return prop(e.text) not in (0,'0','',None)
        if e.tag=='not': return not all(map(one,e))
        if e.tag=='and': return all(map(one,e))
        if e.tag=='or': return any(map(one,e))
        a,b=val(e)[:2]
        if type(a)!=type(b): a,b=str(a),str(b)
        return {'equals':a==b,'not-equals':a!=b,'greater-than':a>b,'less-than':a<b,'greater-than-equals':a>=b,'less-than-equals':a<=b}[e.tag]
    return all(one(e) for e in c)
def hidden(r):
    out=set()
    for a in r.findall('animation'):
        c=a.find('condition')
        if (a.findtext('type') or '').strip()=='select' and c is not None and not test(c):
            out|={o.text.strip() for o in a.findall('object-name')}
    return out
def tree(path, M=Matrix(), skip=(), tag=''):
    """Yields (tag, ac path, matrix)."""
    p=ROOT+re.sub(r'^/?Aircraft/f16/','',path)
    if not os.path.exists(p): print('missing',path); return
    if p.endswith('.ac'): yield tag,p,M,set(); return
    r=ET.parse(p).getroot(); M=M@offs(r.find('offsets'))
    a=(r.findtext('path') or '').strip()
    if a:
        q=ROOT+a[1:] if a.startswith('/Aircraft/Instr') else os.path.join(os.path.dirname(p),a)
        if os.path.exists(q): yield tag or os.path.basename(a)[:-3],q,M,hidden(r)
        else: print('missing ac',a)
    off=hidden(r)
    for m in r.findall('model'):
        n=(m.findtext('name') or '').strip()
        if n in skip or n in off or (m.find('condition') is not None and not test(m.find('condition'))): continue
        q=m.findtext('path').strip()
        if not q.startswith('Aircraft'): q=os.path.relpath(os.path.join(os.path.dirname(p),q),ROOT)
        yield from tree(q,M@offs(m.find('offsets')),skip,n)
