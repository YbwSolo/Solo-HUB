
import bpy, os, json, traceback, time, glob
import addon_utils
addon_utils.enable('bl_ext.user_default.mpfb', default_set=True, persistent=True)
import numpy as np
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
from bl_ext.user_default.mpfb.services.locationservice import LocationService
import bl_ext.user_default.mpfb as M
OUT=r'C:\Users\shays\Documents\SoloHubParkour\tattoo\mpfb'
LOG=open(os.path.join(OUT,'log.txt'),'w')
def L(*a): LOG.write(' '.join(str(x) for x in a)+'\n'); LOG.flush()
UD=LocationService.get_user_data()
TG=os.path.join(os.path.dirname(M.__file__),'data','targets')
def tpath(name):
    for r,_,fs in os.walk(TG):
        for f in fs:
            if f.startswith(name+'.target'): return os.path.join(r,f)
    return None
def mhclo(cat,name):
    c=glob.glob(os.path.join(UD,cat,name,'*.mhclo'))
    return c[0] if c else None
LR=lambda t:['l-'+t,'r-'+t]
SLIDERS=[
 ('headWidth',['head-scale-horiz-decr'],['head-scale-horiz-incr']),('headLength',['head-scale-vert-decr'],['head-scale-vert-incr']),
 ('headShape',['head-round'],['head-square']),('headFat',['head-fat-decr'],['head-fat-incr']),('age',['head-age-decr'],['head-age-incr']),
 ('forehead',['forehead-scale-vert-decr'],['forehead-scale-vert-incr']),('foreheadSlope',['forehead-trans-backward'],['forehead-trans-forward']),
 ('browHeight',['eyebrows-trans-down'],['eyebrows-trans-up']),('browAngle',['eyebrows-angle-down'],['eyebrows-angle-up']),
 ('eyeSize',LR('eye-scale-decr'),LR('eye-scale-incr')),('eyeSpacing',LR('eye-trans-in'),LR('eye-trans-out')),('eyeHeight',LR('eye-trans-down'),LR('eye-trans-up')),
 ('eyeTilt',LR('eye-corner2-down'),LR('eye-corner2-up')),('eyeFold',LR('eye-epicanthus-in'),LR('eye-epicanthus-out')),('eyeBags',LR('eye-bag-decr'),LR('eye-bag-incr')),
 ('noseWidth',['nose-scale-horiz-decr'],['nose-scale-horiz-incr']),('noseLength',['nose-scale-vert-decr'],['nose-scale-vert-incr']),('noseHump',['nose-hump-decr'],['nose-hump-incr']),
 ('noseTip',['nose-point-down'],['nose-point-up']),('nostrils',['nose-flaring-decr'],['nose-flaring-incr']),('noseDepth',['nose-scale-depth-decr'],['nose-scale-depth-incr']),
 ('mouthWidth',['mouth-scale-horiz-decr'],['mouth-scale-horiz-incr']),('upperLip',['mouth-upperlip-volume-decr'],['mouth-upperlip-volume-incr']),('lowerLip',['mouth-lowerlip-volume-decr'],['mouth-lowerlip-volume-incr']),
 ('mouthHeight',['mouth-trans-down'],['mouth-trans-up']),('mouthCorners',['mouth-angles-down'],['mouth-angles-up']),
 ('cheekbones',LR('cheek-bones-decr'),LR('cheek-bones-incr')),('cheeks',LR('cheek-volume-decr'),LR('cheek-volume-incr')),
 ('jaw',['chin-bones-decr'],['chin-bones-incr']),('chinWidth',['chin-width-decr'],['chin-width-incr']),('chinHeight',['chin-height-decr'],['chin-height-incr']),
 ('chinOut',['chin-prominent-decr'],['chin-prominent-incr']),('ears',LR('ear-scale-decr'),LR('ear-scale-incr')),('earsOut',LR('ear-wing-decr'),LR('ear-wing-incr')),
 ('neck',['neck-scale-horiz-decr'],['neck-scale-horiz-incr']),
]
EXPR=[('blink',['eye-left-closure','eye-right-closure']),('smile',['mouth-corner-puller','mouth-elevation']),('wince',['eye-left-slit','eye-right-slit','mouth-compression','eyebrows-left-down','eyebrows-right-down']),('talk',['mouth-open'])]
def combine(obj,name,parts):
    keys=obj.data.shape_keys.key_blocks
    for k in keys: k.value=0
    loaded=[]
    for p in parts:
        fp=tpath(p)
        if not fp: L('missing target',p); continue
        TargetService.load_target(obj,fp,weight=1.0,name='_t_'+p); loaded.append('_t_'+p)
    if not loaded: return None
    for n in loaded: keys[n].value=1.0
    k=obj.shape_key_add(name=name,from_mix=True)
    for n in loaded: obj.shape_key_remove(keys[n])
    k.value=0
    return k
def coords(o):
    a=np.empty(len(o.data.vertices)*3,np.float32); o.data.vertices.foreach_get('co',a); return a
def build(body,macro):
    bpy.ops.wm.read_homefile(use_empty=True)
    info=TargetService.get_default_macro_info_dict(); info.update(macro)
    base=HumanService.create_human(mask_helpers=False,detailed_helpers=True,extra_vertex_groups=True,feet_on_ground=True,scale=0.1,macro_detail_dict=info)
    TargetService.bake_targets(base)
    HumanService.add_builtin_rig(base,'mixamo')
    arm=base.parent if base.parent and base.parent.type=='ARMATURE' else [o for o in bpy.data.objects if o.type=='ARMATURE'][0]
    L(body,'bones',len(arm.data.bones),'hand head',tuple(round(x,3) for x in arm.data.bones['mixamorig:LeftHand'].head_local),'forearm',tuple(round(x,3) for x in arm.data.bones['mixamorig:LeftForeArm'].head_local))
    parts={}
    def add(cat,name,kind,mat='MAKESKIN'):
        f=mhclo(cat,name)
        if not f: L('no mhclo',cat,name); return None
        before=set(bpy.data.objects)
        HumanService.add_mhclo_asset(f,base,asset_type=kind,subdiv_levels=0,material_type=mat)
        new=[o for o in bpy.data.objects if o not in before and o.type=='MESH']
        return new[0] if new else None
    parts['eyes']=add('eyes','high-poly','Eyes')
    parts['lashes']=add('eyelashes','eyelashes01','Eyelashes')
    parts['teeth']=add('teeth','teeth_base','Teeth')
    parts['tongue']=add('tongue','tongue01','Tongue')
    skin=glob.glob(os.path.join(UD,'skins','young_caucasian_%s'%body,'*.mhmat'))
    if skin: HumanService.set_character_skin(skin[0],base,skin_type='MAKESKIN')
    # face controls
    if not base.data.shape_keys: base.shape_key_add(name='Basis')
    keys=[]
    for name,neg,pos in SLIDERS:
        if combine(base,name+'-',neg): keys.append(name+'-')
        if combine(base,name+'+',pos): keys.append(name+'+')
    for name,ps in EXPR:
        if combine(base,'x-'+name,ps): keys.append('x-'+name)
    L(body,'keys',len(keys))
    # everything that sits on the face follows it: refit per key, kept as that piece's own shape key
    def follow(o):
        if not o: return
        kb=base.data.shape_keys.key_blocks
        for k in kb: k.value=0
        HumanService.refit(base); rest=coords(o)
        res={}
        for k in keys:
            for kk in kb: kk.value=0
            kb[k].value=1.0
            HumanService.refit(base)
            res[k]=coords(o)
        for kk in kb: kk.value=0
        HumanService.refit(base)
        o.shape_key_clear() if o.data.shape_keys else None
        b=o.shape_key_add(name='Basis'); o.data.vertices.foreach_set('co',rest)
        for k,c in res.items():
            if np.abs(c-rest).max()<1e-5: continue
            sk=o.shape_key_add(name=k,from_mix=False); sk.data.foreach_set('co',c)
    for n in ('eyes','lashes','teeth','tongue'): follow(parts.get(n))
    for m in base.modifiers:
        if m.type=='MASK': base.modifiers.remove(m)
    def export(path,objs):
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs+[arm]: o.select_set(True)
        bpy.context.view_layer.objects.active=arm
        bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',use_selection=True,export_skins=True,export_morph=True,export_morph_normal=False,export_animations=False,export_apply=False,export_image_format='JPEG',export_jpeg_quality=88)
    # hair, brows, clothes: one file each
    for cat,kind,names,face in (('hair','Hair',sorted(os.listdir(os.path.join(UD,'hair'))),True),('eyebrows','Eyebrows',sorted(os.listdir(os.path.join(UD,'eyebrows'))),True),('clothes','Clothes',sorted(os.listdir(os.path.join(UD,'clothes'))),False)):
        for n in names:
            try:
                o=add(cat,n,kind)
                if not o: continue
                if face: follow(o)
                export(os.path.join(OUT,'%s-%s-%s.glb'%(body,cat,n)),[o])
                bpy.data.objects.remove(o)
                L('ok',body,cat,n)
            except Exception: L('ERR',body,cat,n,traceback.format_exc()[-400:])
    # helper geometry off the body
    bpy.context.view_layer.objects.active=base
    vg=base.vertex_groups.get('body')
    if vg:
        import bmesh
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.object.vertex_group_set_active(group='body'); bpy.ops.object.vertex_group_deselect(); bpy.ops.mesh.delete(type='VERT'); bpy.ops.object.mode_set(mode='OBJECT')
    export(os.path.join(OUT,body+'.glb'),[base]+[p for p in parts.values() if p])
    L(body,'body exported',len(base.data.vertices))

    pass
for body,macro in (('male',{'gender':1.0,'muscle':0.62,'weight':0.5,'height':0.55}),('female',{'gender':0.0,'muscle':0.5,'weight':0.48,'height':0.45})):
    try: build(body,macro)
    except Exception: L('ERR build',body,traceback.format_exc())
L('ALL DONE')
