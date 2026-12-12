// 브라우저 체험에서 사용하는 열 가지 퀘스트와 자체 체험 자료입니다.
const read = (title, text) => ({ type: 'DOCUMENT_READ', title, text, seconds: 8 });
const media = (type, title, file, seconds, text) => ({
  type, title, src: new URL('./samples/' + file, import.meta.url).href, seconds, text,
});
const write = (title, text) => ({ type: 'TEXT_SUBMISSION', title, text, maxLength: 1000 });
const reward = (title, item) => ({ type: 'NPC_DIALOGUE', title, item });
const quiz = (title, prompt, choices, answer) => ({
  type: 'QUIZ', title, questions: [{ prompt, choices }], answer,
});

const missions = [
  ['master', '야심작', '야심작에서 R 시 감상', '두 편의 짧은 체험 시를 읽고 마음에 남은 구절을 기록하세요.', [
    read('아침의 길', '아침 첫 빛이 바위에 닿으면 길이 한 뼘씩 환해집니다. 오늘 내가 건넬 작은 인사도 누군가의 아침빛이 되기를.'),
    read('물가에서', '물 위로 바람이 지나가면 작은 물결이 먼 곳까지 갑니다. 오늘 내가 한 작은 친절도 그렇게 번져 가면 좋겠습니다.'),
    write('마음에 남은 구절', '기억하고 싶은 한 문장과 그 이유를 적어 보세요.'),
  ]],
  ['spiritfalls', '성령폭포', '성령폭포에서 성령톡톡 듣기', '체험용 폭포 소리를 듣고 한 줄 답장을 쓰세요.', [
    media('AUDIO_PLAY', '물소리 사이의 쉼', 'waterfall.mp3', 10, '체험용 폭포 소리입니다. 들으면서 주변에서 놓쳤던 소리나 풍경을 떠올려 보세요.'),
    write('한 줄 답장', '잠시 멈춰 보니 어떤 것이 눈에 들어왔나요?'),
  ]],
  ['banquet', '성령님 자리', '성령님 자리에서 명곡 감상', '체험용 연주를 듣고 마음에 남은 느낌을 적으세요.', [
    media('AUDIO_PLAY', '음악을 듣는 마음', 'reflection.mp3', 10, '짧은 체험용 연주입니다. 멜로디의 어떤 부분이 기억에 남나요?'),
    write('감상 기록', '연주를 들으며 떠올린 느낌을 적어 보세요.'),
  ]],
  ['symbol', 'SS솔', 'SS솔에서 별빛사연 빈칸 채우기', '짧은 사연을 읽고 빈칸에 들어갈 단어를 고르세요.', [
    quiz('별빛사연', '친구가 혼자 정리하고 있을 때 함께 도왔습니다. 이 사연에 어울리는 말은 무엇인가요?', ['무관심', '배려', '서두름'], '배려'),
  ]],
  ['target', '하나님 길', '하나님 길에서 감사 편지 쓰기', '고마웠던 일을 떠올리고 짧은 감사 편지를 쓰세요.', [
    write('감사 편지', '누구의 어떤 행동이 고마웠나요? 감사한 마음을 한두 문장에 담아 보세요.'),
  ]],
  ['saint', '성자바위', '성자바위에서 주일퀴즈', '체험용 주일퀴즈에 도전하세요.', [
    quiz('주일퀴즈', '“네 이웃을 네 자신과 같이 사랑하라”에서 사랑해야 할 사람은 누구인가요?', ['이웃', '나만', '아무도 없음'], '이웃'),
    reward('붕어빵 받기', 'fish'),
  ]],
  ['field', '운동장', '운동장에서 R체조', '가볍게 몸을 풀고 약수 보상을 받으세요.', [
    media('VIDEO_PLAY', '짧은 준비운동', 'exercise.mp4', 13, '체험용 운동 영상입니다. 화면의 안내에 맞춰 가볍게 몸을 풀어 보세요.'),
    reward('약수 받기', 'water'),
  ]],
  ['deck', '전망대', '전망대에서 2027년 신앙 목표 쓰기', '다음 주부터 시작할 수 있는 목표를 적으세요.', [
    write('신앙 목표', '언제, 어디서, 무엇을 실천할까요? 작은 행동 하나를 적어 보세요.'),
  ]],
  ['godhall', '하나님 전', '하나님 전에서 수석퀴즈', '돌의 모양과 무늬를 관찰하는 문제를 풀어 보세요.', [
    quiz('수석퀴즈', '수석의 인상을 비교할 때 직접 관찰하는 것은 무엇인가요?', ['돌의 모양과 무늬', '보는 사람의 이름', '화면의 시계'], '돌의 모양과 무늬'),
    reward('건빵 받기', 'biscuit'),
  ]],
  ['face', '문턱바위', '문턱바위에서 Rvlog 감상', '지금까지의 탐방을 돌아보고 마지막 한 줄을 남기세요.', [
    media('VIDEO_PLAY', '탐방 돌아보기', 'walk.mp4', 13, '체험용 탐방 영상입니다. 가장 기억에 남은 장소를 떠올려 보세요.'),
    write('마지막 한 줄', '가장 기억에 남는 장소와 앞으로 실천하고 싶은 일 한 가지를 적으세요.'),
  ]],
];

export const browserMissions = missions.map(([placeId, placeName, title, description, steps], index) => ({
  id: 'q' + (index + 1), placeId, placeName, title, description, steps,
  releaseDay: index + 1, version: 1, base: 3, sample: true,
  items: steps.flatMap(step => step.item ? [step.item] : []),
  stepCount: steps.length,
  estimatedSeconds: steps.reduce((total, step) => total + (step.seconds ?? 0), 0),
  sequence: steps.map(step => step.title),
  bonusOptions: [],
}));

// 야심작에 나란히 놓인 팻말은 기존 두 감상 단계와 연결합니다.
export const masterWorks = browserMissions[0].steps.slice(0, 2).map((step, index) => ({
  id: index === 0 ? 'morning-road' : 'waterside',
  title: step.title,
  text: step.text,
  seconds: step.seconds,
  dx: index === 0 ? -1.65 : 1.65,
  dz: 1.25,
  bonusPoints: 1,
}));
