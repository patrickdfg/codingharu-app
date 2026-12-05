"""Embed the public pet catalogue in the Apps Script server; server owns prices."""
import json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
catalog=json.loads((root/'pets/catalog.json').read_text())
path=root/'server/record.gs';src=path.read_text();start='// BEGIN PET CATALOG';end='// END PET CATALOG'
block=start+'\nconst PET_CATALOG_ = '+json.dumps(catalog,ensure_ascii=False,separators=(',',':'))+';\n'+end
if start in src:src=src[:src.index(start)]+block+src[src.index(end)+len(end):]
else:src=src.replace('const DEVICE_DAYS_',block+'\nconst DEVICE_DAYS_',1)
path.write_text(src)
