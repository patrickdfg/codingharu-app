// 합성 체험 배역과 연출. 운영 회차는 검수한 회차 설정만 공개한다.
export const CAMP_MODELS={
  avatar:'기본 캐릭터', sport:'축구복 안내자', teacher:'선생님 배역',god:'하나님 배역',spirit:'성령님 배역',angel:'천사 배역',
  cape:'망토 또는 전투복',crown:'특별 면류관',star:'교사 별 배지',fish:'붕어빵',water:'약수',biscuit:'건빵',mailbox:'우체통',note:'나무 쪽지',
};
const teacher=(dialogue,motion='greet',outfit='plain')=>({name:'선생님 배역',role:'teacher',dialogue,motion,outfit});
export const QUEST_CAST={
  q1:[teacher('야심작의 제목 팻말을 골라 작품을 만나 보세요.')],
  q2:[{name:'성령님 배역',role:'spirit',outfit:'robe',motion:'welcome',dialogue:'폭포 앞에서 오늘의 오디오를 듣고 답장을 남겨 보세요.'}],
  q3:[teacher('오늘의 영상을 감상한 뒤 함께 박수를 보내요.','clap')],
  q4:[teacher('별빛사연의 빈칸을 채워 보세요.','praise')],
  q5:[{name:'하나님 배역',role:'god',outfit:'robe',motion:'greet',dialogue:'기도표적솔 사연을 읽고 감사 편지를 써 보세요.'},
    {name:'천사 배역',role:'angel',outfit:'robe',motion:'mailbox',dialogue:'감사 편지가 담긴 우체통을 전해요.'}],
  q6:[teacher('주일퀴즈에 도전하고 붕어빵을 받아 보세요.','fish-bread')],
  q7:[teacher('같이 운동하며 영광돌리지 않을래요? 체조가 끝나면 약수를 받아요.','water','sport')],
  q8:[teacher('전망대에서 신앙 목표를 적어 나무에 걸어 보세요.','bless')],
  q9:[teacher('수석을 살펴보고 퀴즈를 풀어 보세요.','cracker')],
  q10:[teacher('영상을 보고 어떤 부분을 성장시키고 싶은지 답장을 적어 보세요.','clap')],
};

// 공개 체험의 기본 견본에만 쓰는 마무리 안내. 운영자가 올린 판의 대사·연출은 바꾸지 않는다.
export const SAMPLE_FINALE={
  q3:{effect:'clap',message:'감상을 마치고 함께 박수를 보냈어요.'},
  q4:{effect:'wave',message:'빈칸을 모두 채웠어요. 선생님 배역이 격려의 인사를 건넵니다.'},
  q5:{effect:'letter',message:'감사 편지를 우체통에 넣었어요.'},
  q8:{effect:'note',message:'전망대 나무에 목표를 담은 쪽지를 걸었어요.'},
  q10:{effect:'clap',message:'영상을 끝까지 감상했어요. 한 걸음 더 성장한 나에게 박수를 보내요.'},
};
