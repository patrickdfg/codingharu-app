import { LocalPlayer } from '../js/player.js';

const START_DISTANCE = 5.6;
const START_PITCH = 0.245;

// 궤도 카메라의 시선 수평 벡터는 (-sin(yaw), -cos(yaw))이고 pitch가 클수록 아래를 본다.
// 캠프의 왼쪽 드래그는 오른쪽 공간을, 위쪽 드래그는 아래쪽 공간을 보여 준다.
export class CampPlayer extends LocalPlayer {
  constructor(camera, canvas, options) {
    super(camera,canvas,options);
    this.dist=this.distTarget=START_DISTANCE;
    this.pitch=START_PITCH;

    // 메뉴를 사용한 뒤에도 무대를 다시 누르면 방향키와 확대 키가 무대로 돌아온다.
    canvas.addEventListener('pointerdown',()=>canvas.focus({preventScroll:true}));
    canvas.addEventListener('keydown',e=>{
      if (!this.enabled || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key==='+' || e.key==='=') this.zoom(0.84);
      else if (e.key==='-') this.zoom(1/0.84);
      else if (e.key==='0') this.resetCamera();
      else return;
      e.preventDefault();
    });
    canvas.addEventListener('lostpointercapture',e=>{
      if (!this.pointers.delete(e.pointerId)) return;
      this.pinchDist=0;
      this.lookActive=false;
    });
    window.addEventListener('blur',()=>{
      this.pointers.clear();
      this.pinchDist=0;
      this.lookActive=false;
      this.releaseJoystick?.();
    });
  }

  resetCamera() {
    super.resetCamera();
    this.dist=this.distTarget=START_DISTANCE;
    this.pitch=START_PITCH;
  }

  zoom(factor) {
    if (!(factor>0) || !Number.isFinite(factor)) return;
    super.zoom(factor);
    // 최대 확대에서도 발과 머리 위 이름표를 함께 담고, 축소해도 걷는 방향이 보인다.
    this.distTarget=Math.max(3.4,Math.min(16,this.distTarget));
  }

  updateCameraModes(dt) {
    const active=super.updateCameraModes(dt);
    if (!active || this.cameraMode!=='third') return active;
    // 벽에 밀려 들어오거나 확대했을 때는 몸통 쪽으로 시선을 낮춘다.
    // 실제 충돌 위치는 그대로 두고, 아래 조작판 뒤로 발이 잘리는 부분만 줄인다.
    const distance=this.camera.position.distanceTo(this.focus);
    if (!this.hideSelf && distance>1 && distance<START_DISTANCE) {
      const offset=Math.min(0.42,(START_DISTANCE-distance)*0.16,(distance-1)*0.5);
      this.camDir.copy(this.focus);
      this.camDir.y-=offset;
      this.camera.lookAt(this.camDir);
    }
    return true;
  }

  bindJoystick(base,knob) {
    super.bindJoystick(base,knob);
    // 기본 플레이어의 포인터 소유·해제 처리를 유지하고 실제 손잡이 크기에 맞춰 이동량을 환산한다.
    let cx,cy,radius;
    const steer=e=>{
      if (!this.joy.active || !base.hasPointerCapture(e.pointerId)) return;
      const dx=e.clientX-cx, dy=e.clientY-cy;
      const d=Math.hypot(dx,dy);
      const amount=Math.max(0,Math.min(1,(d-4)/(radius-4)));
      this.joy.x=amount*dx/(d||1);
      this.joy.y=-amount*dy/(d||1);
      knob.style.transform=`translate(${this.joy.x*radius}px,${-this.joy.y*radius}px)`;
    };
    base.addEventListener('pointerdown',e=>{
      const r=base.getBoundingClientRect();
      cx=r.left+r.width/2;
      cy=r.top+r.height/2;
      radius=Math.max(16,(r.width-knob.offsetWidth)/2);
      steer(e);
    });
    base.addEventListener('pointermove',steer);
  }

  pickGround(x, y) {
    if (this.enabled && this.interactAt?.(x,y)) return null;
    return super.pickGround(x,y);
  }
  lookDrag(dx, dy, event) {
    // 좁은 세로 화면과 근접 촬영에서는 손끝의 작은 움직임으로 시선이 튀지 않게 한다.
    const touch=event.pointerType==='touch';
    const sensitivity=(touch?0.78:1)*Math.min(1,(this.dist??START_DISTANCE)/START_DISTANCE);
    super.lookDrag((this.reverseHorizontal ? dx : -dx)*sensitivity,-dy*sensitivity,event);
  }
}
