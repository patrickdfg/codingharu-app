// 홈에서 전체 지형을 읽지 않고도 월드와 같은 장소명을 사용한다.
export const destinations = [
  ['prayer','기도동산'],['master','야심작'],['spiritfalls','성령폭포'],
  ['banquet','성령님 자리',true],['symbol','SS솔',true],['target','기도표적솔'],
  ['saint','성자바위'],['field','운동장'],['deck','전망대'],['godhall','하나님 전'],
  ['face','문턱바위',true]
].map(([id,name,provisional=false],day)=>Object.freeze({id,name,day,provisional}));
