// Generated incremental Pets.gs. See pets/README.md. No credentials.
const PET_CATALOG_ADDON_ = {"version":1,"items":[{"id":"leaf-pin","name":"새싹 핀","slot":"head","price":0,"level":1,"art":"leaf"},{"id":"star-crown","name":"반짝 별 왕관","slot":"head","price":150,"level":1,"art":"crown"},{"id":"explorer-cap","name":"숲 탐험 모자","slot":"head","price":200,"level":1,"art":"cap"},{"id":"moon-hat","name":"달빛 마법 모자","slot":"head","price":300,"level":1,"art":"wizard"},{"id":"mint-scarf","name":"민트 목도리","slot":"outfit","price":0,"level":1,"art":"scarf"},{"id":"berry-bow","name":"딸기 리본","slot":"outfit","price":120,"level":1,"art":"bow"},{"id":"rainbow-cape","name":"무지개 망토","slot":"outfit","price":250,"level":1,"art":"cape"},{"id":"star-wand","name":"별빛 지팡이","slot":"hand","price":180,"level":1,"art":"wand"},{"id":"flower-bunch","name":"작은 꽃다발","slot":"hand","price":100,"level":1,"art":"flowers"},{"id":"forest-room","name":"반짝숲 쉼터","slot":"background","price":0,"level":1,"art":"forest"},{"id":"sunset-room","name":"노을 언덕","slot":"background","price":180,"level":1,"art":"sunset"},{"id":"star-room","name":"별빛 밤하늘","slot":"background","price":250,"level":1,"art":"night"},{"id":"cloud-room","name":"몽실 구름섬","slot":"background","price":0,"level":3,"art":"cloud"}],"levels":[{"level":1,"count":0,"name":"처음 만난 친구","action":"인사하기","pose":1},{"level":2,"count":5,"name":"호기심 친구","action":"함께 도전!","pose":2},{"level":3,"count":15,"name":"반짝이는 친구","action":"꿈 이야기","pose":5},{"level":4,"count":30,"name":"든든한 단짝","action":"친구들과 찰칵","pose":7}],"badges":[{"id":"cos3","name":"COS 3급","short":"COS · 3","color":"#91bda1"},{"id":"cos2","name":"COS 2급","short":"COS · 2","color":"#81accb"},{"id":"cos1","name":"COS 1급","short":"COS · 1","color":"#b09ad0"},{"id":"cospro3","name":"COS Pro 3급","short":"PRO · 3","color":"#e1ae79"},{"id":"cospro2","name":"COS Pro 2급","short":"PRO · 2","color":"#d695a8"},{"id":"ctaa2","name":"CTAA 2급","short":"CTAA · 2","color":"#80bdbb"},{"id":"ctaa1","name":"CTAA 1급","short":"CTAA · 1","color":"#c2a35c"}]};
function petAction_(action) {
  const actions = {
petGet(req) {
    const id = petAddonStudent_(req); let out;
    withLock_(() => { out = petAddonView_(id); }); return out;
  },
  petSave(req) {
    const id = petAddonStudent_(req); let out;
    withLock_(() => {
      const view = petAddonView_(id), old = view.pet, input = req.pet || {};
      if (Number(req.revision) !== old.revision) throw new Error('다른 화면에서 펫이 바뀌었어요. 다시 불러온 뒤 저장해 주세요.');
      if (!['maru','nuri','tori','lumi','coco','mongi'].includes(input.character)) throw new Error('함께할 친구를 골라 주세요.');
      const nickname = String(input.nickname || '').replace(/\s+/g, ' ').trim();
      if (!nickname || Array.from(nickname).length > 12 || /[<>\x00-\x1f]/.test(nickname)) throw new Error('별명은 꺾쇠 없이 1~12글자로 적어 주세요.');
      if (typeof input.visible !== 'boolean' || typeof input.motion !== 'boolean') throw new Error('함께 다니기 설정을 확인해 주세요.');
      const equipped = {};
      ['head','outfit','hand','background'].forEach(slot => {
        const key = input.equipped && input.equipped[slot] || '';
        if (key && !view.catalog.items.some(x => x.id === key && x.slot === slot && view.owned.includes(key))) throw new Error('아직 가지고 있지 않은 꾸미기예요.');
        equipped[slot] = key;
      });
      const badge = String(input.badge || '');
      if (badge && !view.badges.some(x => x.id === badge)) throw new Error('아직 취득하지 않은 자격증 훈장이에요.');
      const pet = {badge:badge,character:input.character,nickname:nickname,visible:input.visible,motion:input.motion,equipped:equipped,revision:old.revision+1};
      const sh = petAddonSheet_('pets'), rows = petAddonRows_('pets'), i = rows.findIndex(r => String(r[0]) === id), line = [id, JSON.stringify(pet), new Date()];
      if (i < 0) sh.appendRow(line); else sh.getRange(i+2,1,1,3).setValues([line]);
      out = petAddonView_(id);
    }); return out;
  },
  petBuy(req) {
    const id = petAddonStudent_(req);
    if (['price','amount','points','owned','level'].some(k => Object.prototype.hasOwnProperty.call(req,k))) throw new Error('꾸미기 가격은 서버에서 정해요.');
    let out;
    withLock_(() => {
      const view = petAddonView_(id), item = view.catalog.items.find(x => x.id === req.itemId);
      if (!view.pet.character) throw new Error('먼저 함께할 친구를 등록해 주세요.');
      if (!item || item.level > view.growth.level) throw new Error('아직 열리지 않은 꾸미기예요.');
      if (view.owned.includes(item.id)) { out = Object.assign(view,{purchased:false}); return; }
      if (view.points < item.price) throw new Error('포인트가 모자라요. 수업을 마치고 다시 만나 볼까요?');
      // The single points row IS the ownership receipt. A retry after a lost response cannot debit twice.
      sheet_('points').appendRow([id,new Date(),'pet-shop','pet:'+item.id,-item.price,pointsText_('펫 꾸미기 · '+item.name),'펫 상점']);
      out = Object.assign(petAddonView_(id),{purchased:true});
    }); return out;
  },
  petBadgeList(req) {
    if (req.sid) throw new Error('선생님 계정에서 확인해 주세요.');
    teacher_(req.auth); const id = String(student_(req.studentId)[0]); let badges;
    withLock_(() => { badges = petAddonBadges_(id); }); return {badges:badges,catalog:PET_CATALOG_ADDON_.badges};
  },
  petBadgeAward(req) {
    if (req.sid) throw new Error('선생님 계정에서만 훈장을 등록할 수 있어요.');
    const teacher = teacher_(req.auth), id = String(student_(req.studentId)[0]);
    const badge = PET_CATALOG_ADDON_.badges.find(x => x.id === req.badgeId), day = String(req.date || '');
    const today = Utilities.formatDate(new Date(),'Asia/Seoul','yyyy-MM-dd');
    if (!badge || !/^\d{4}-\d{2}-\d{2}$/.test(day) || isNaN(new Date(day+'T00:00:00Z').getTime()) || new Date(day+'T00:00:00Z').toISOString().slice(0,10) !== day || day > today) throw new Error('자격증 종류와 실제 취득일을 확인해 주세요.');
    let badges;
    withLock_(() => {
      const rows = petAddonRows_('petBadges'), i = rows.findIndex(r => String(r[0]) === id && r[1] === badge.id);
      const row = [id,badge.id,day,teacher.email,new Date()];
      // One slot per qualification. Repeated confirmation cannot create extra medals or points.
      if (i < 0) petAddonSheet_('petBadges').appendRow(row); else petAddonSheet_('petBadges').getRange(i+2,1,1,5).setValues([row]);
      badges = petAddonBadges_(id);
    }); return {badges:badges,catalog:PET_CATALOG_ADDON_.badges};
  },
  petBadgeRevoke(req) {
    if (req.sid) throw new Error('선생님 계정에서만 훈장을 정정할 수 있어요.');
    teacher_(req.auth); const id = String(student_(req.studentId)[0]);
    if (!PET_CATALOG_ADDON_.badges.some(x => x.id === req.badgeId)) throw new Error('자격증을 확인해 주세요.');
    let badges;
    withLock_(() => {
      const rows = petAddonRows_('petBadges');
      for (let i=rows.length-1;i>=0;i--) if (String(rows[i][0]) === id && rows[i][1] === req.badgeId) petAddonSheet_('petBadges').deleteRow(i+2);
      badges = petAddonBadges_(id);
    }); return {badges:badges,catalog:PET_CATALOG_ADDON_.badges};
  },
  };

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
function petAddonStudent_(req) {
  if (!req.sid) throw new Error('학생으로 로그인해 주세요.');
  checkSid_(req.sid,req.studentId); return String(student_(req.studentId)[0]);
}
function petAddonView_(id) {
  const all = rows_('points').filter(r => String(r[0]) === id);
  // Growth follows distinct rewarded activities, never purchases or teacher balance edits.
  const activities = new Set(all.filter(r => Number(r[4]) > 0 && !['teacher','pet-shop'].includes(String(r[2]))).map(r => String(r[2])+':'+String(r[3]))).size;
  const level = PET_CATALOG_ADDON_.levels.filter(l => activities >= l.count).slice(-1)[0];
  const growth = {level:level.level,name:level.name,count:activities,next:PET_CATALOG_ADDON_.levels.find(l => l.count > activities) || null};
  const owned = PET_CATALOG_ADDON_.items.filter(x => (x.price === 0 && x.level <= growth.level) || all.some(r => String(r[2]) === 'pet-shop' && String(r[3]) === 'pet:'+x.id && Number(r[4]) === -x.price)).map(x => x.id);
  let pet = {character:'',nickname:'',equipped:{head:'',outfit:'',hand:'',background:'forest-room'},badge:'',visible:true,motion:true,revision:0};
  const row = petAddonRows_('pets').find(r => String(r[0]) === id);
  if (row && row[1]) pet = Object.assign(pet, JSON.parse(String(row[1])));
  else {
    // Preserve free pets saved before the shop server was deployed; never trust legacy ownership or medals.
    const old = findWorkbook_(id,'codemaru-pet-v1');
    if (old) {
      let legacy = {}; try { legacy = JSON.parse(old.row[10] || '{}'); } catch(e) {}
      if (['maru','nuri','tori','lumi','coco','mongi'].includes(legacy.character)) {
        pet.character = legacy.character; pet.nickname = Array.from(String(legacy.nickname || '').replace(/[<>\x00-\x1f]/g,'')).slice(0,12).join('');
        pet.visible = legacy.visible !== false; pet.motion = legacy.motion !== false;
        ['head','outfit','hand','background'].forEach(slot => {const key = legacy.equipped && legacy.equipped[slot];if(PET_CATALOG_ADDON_.items.some(x => x.id === key && x.slot === slot && x.price === 0 && x.level === 1))pet.equipped[slot]=key;});
      }
    }
  }
  const badges = petAddonBadges_(id);
  if (pet.badge && !badges.some(x => x.id === pet.badge)) pet.badge = '';
  return {badges:badges,shopReady:true,pet:pet,owned:owned,points:all.reduce((n,r)=>n+(Number(r[4]) || 0),0),growth:growth,catalog:PET_CATALOG_ADDON_};
}
function petAddonBadges_(id) {
  return petAddonRows_('petBadges').filter(r => String(r[0]) === id && PET_CATALOG_ADDON_.badges.some(x => x.id === r[1])).map(r => ({id:String(r[1]),date:r[2] instanceof Date ? Utilities.formatDate(r[2],'Asia/Seoul','yyyy-MM-dd') : String(r[2])}));
}
function petAddonSheet_(key) {
  const config = {pets:['코드마루 펫',['학생 번호','펫(JSON)','저장 시각']],petBadges:['자격증 훈장',['학생 번호','훈장 ID','취득일','등록 선생님','수정 시각']]};
  const spec = config[key]; if(!spec)throw Error('잘못된 펫 기록입니다.');
  const ss=SpreadsheetApp.getActive();let sh=ss.getSheetByName(spec[0]);
  if(!sh){sh=ss.insertSheet(spec[0]);sh.appendRow(spec[1]);sh.setFrozenRows(1);}return sh;
}
function petAddonRows_(key) {
  const sh=petAddonSheet_(key),width=key==='pets'?3:5;
  return sh.getLastRow()>1?sh.getRange(2,1,sh.getLastRow()-1,width).getValues():[];
}
