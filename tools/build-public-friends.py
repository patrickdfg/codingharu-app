"""Export ONLY owner-authored brand art and fictional profiles to the public site.

Usage: python tools/build-public-friends.py /path/to/private/class
Never exports lessons, .ent files, answers, credentials, or student records.
Episodes are separately authored in characters/episodes.json in this repository.
"""
import json, runpy, subprocess, sys
from pathlib import Path
from PIL import Image

root=Path(__file__).resolve().parents[1]
source=Path(sys.argv[1]).resolve()
data=runpy.run_path(str(source/'work/codemaru_friends.py'))
out=root/'characters';(out/'poses').mkdir(parents=True,exist_ok=True)
fields=['id','name','identity','color','light','motif','tags','line','short','origin','personality','strength','difficulty','growth','dream','friends','episode']
cast={'world':data['WORLD'],'characters':[{key:char[key] for key in fields} for char in data['CAST']]}
meta={}
for char in cast['characters']:
    name=char['id']
    assert name in ['maru','nuri','tori','lumi','coco','mongi']
    subprocess.run(['convert',str(source/'assets/entry-original'/(name+'.png')),'-resize','640x640>','-quality','88','-strip',str(out/(name+'.webp'))],check=True)
    atlas=source/'assets/entry-original/poses'/(name+'.png')
    target=out/'poses'/(name+'.webp')
    subprocess.run(['convert',str(atlas),'-resize','1600x>','-quality','90','-strip',str(target)],check=True)
    with Image.open(target) as image:meta[name]={'width':image.width,'height':image.height,'columns':4,'rows':2,'labels':data['POSE_LABELS'][name]}
subprocess.run(['convert',str(source/'assets/entry-original/friends.png'),'-resize','1600x>','-quality','88','-strip',str(out/'friends.webp')],check=True)
subprocess.run(['convert',str(source/'work/codemaru-character-history/forest-world.png'),'-resize','1600x>','-quality','90','-strip',str(out/'world.webp')],check=True)
(out/'cast.json').write_text(json.dumps(cast,ensure_ascii=False,indent=2)+'\n')
(out/'poses.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
print('Exported six fictional profiles, 48 illustrated poses, group/world art; no lesson or account data.')
