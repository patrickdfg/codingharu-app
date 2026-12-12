// 비운영 회차에서만 서버가 요청하는 짧은 무음성 합성 효과음.
export function playCaptureChime() {
  const Audio=window.AudioContext;
  if (!Audio) return;
  const ctx=new Audio();
  ctx.resume().then(()=>{
    const gain=ctx.createGain(),osc=ctx.createOscillator(),at=ctx.currentTime;
    osc.type='sine';
    osc.frequency.setValueAtTime(523.25,at);
    osc.frequency.setValueAtTime(783.99,at+.095);
    gain.gain.setValueAtTime(.0001,at);
    gain.gain.exponentialRampToValueAtTime(.06,at+.016);
    gain.gain.exponentialRampToValueAtTime(.0001,at+.32);
    osc.connect(gain).connect(ctx.destination);
    osc.onended=()=>void ctx.close().catch(()=>{});
    osc.start(at);osc.stop(at+.33);
  }).catch(()=>void ctx.close().catch(()=>{}));
}
