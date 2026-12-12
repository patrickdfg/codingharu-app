export const assetTypes={
  npc:'주요 안내 인물',avatar:'일반 캐릭터',outfit:'의상',cape:'망토',armor:'전투복',sport:'축구복',crown:'면류관',star:'별 배지',
  animal:'동물',sign:'팻말',mailbox:'우체통',gift:'선물',prop:'기타 소품',sound:'효과음',animation:'동작이 담긴 모델',
};
export const bankSlots={
  avatar:['기본 캐릭터','avatar'],teacher:['선생님 배역','npc'],spirit:['성령님 배역','npc'],god:['하나님 배역','npc'],angel:['천사 배역','npc'],
  sport:['축구복 안내자','sport','outfit'],cape:['보상 망토·전투복','cape','armor','outfit'],crown:['새벽 면류관','crown'],star:['교사 별 배지','star'],
  fish:['붕어빵','gift','prop'],biscuit:['건빵','gift','prop'],water:['약수','gift','prop'],mailbox:['우체통','mailbox','prop'],note:['나무 쪽지','prop','gift'],
  snake:['뱀','animal'],crow:['까마귀','animal'],boar:['멧돼지','animal'],sound:['포획 효과음','sound'],
};
export const bankRef = src => typeof src==='string' && /^bank:[a-f0-9-]{36}$/.test(src);
export async function bankBytes(api,id) {
  const {data}=await api('content-model-read',{id});
  return Uint8Array.from(atob(data),c=>c.charCodeAt(0));
}
export async function asBase64(blob) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=()=>reject(Error('파일을 읽지 못했습니다. 파일을 다시 선택해 주세요.'));
    reader.readAsDataURL(blob);
  });
}
