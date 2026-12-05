"""Generate the incremental Pets.gs implementation without touching existing server code."""
from pathlib import Path
root=Path(__file__).resolve().parents[1];s=(root/'server/record.gs').read_text()
catalog=s[s.index('const PET_CATALOG_'):s.index('// END PET CATALOG')].strip()
actions=s.split('// BEGIN PET ACTIONS\n',1)[1].split('// END PET ACTIONS',1)[0].strip()
helpers=s.split('// BEGIN PET HELPERS\n',1)[1].split('// END PET HELPERS',1)[0].strip()
wrapper='''
  if (actions[action]) return actions[action];
  if (action === 'studentDelete') return function(req) {
    const out = ACTIONS_.studentDelete(req);
    withLock_(() => {
      ['pets','petBadges'].forEach(key => {
        const rows = petAddonRows_(key); let count = 0;
        for(let i=rows.length-1;i>=0;i--) if(String(rows[i][0]) === String(req.id)) { petAddonSheet_(key).deleteRow(i+2); count++; }
        if(out.deleted && out.deleted.removed) out.deleted.removed[key] = (out.deleted.removed[key] || 0)+count;
      });
    }); return out;
  };
  return null;
}
'''
body='// Generated incremental Pets.gs. See pets/README.md. No credentials.\n'+catalog+'\nfunction petAction_(action) {\n  const actions = {\n'+actions+'\n  };\n'+wrapper+helpers+'\n'
for old,new in [('PET_CATALOG_','PET_CATALOG_ADDON_'),('petStudent_','petAddonStudent_'),('petView_','petAddonView_'),('petBadges_','petAddonBadges_')]:body=body.replace(old,new)
for key in ['pets','petBadges']:
 body=body.replace("rows_('"+key+"')", "petAddonRows_('"+key+"')").replace("sheet_('"+key+"')", "petAddonSheet_('"+key+"')")
body+=(root/'tools/pet-addon-tables.txt').read_text()
(root/'server/pets-addon.gs').write_text(body)
