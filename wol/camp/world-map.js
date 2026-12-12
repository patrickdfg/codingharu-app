import { drawMapView, MAP_BOUNDS, prepareMapBase } from '../js/minimap.js';
import { BOUNDARY, PATHS, POND_POLY, LAWN_POLY, PLAZA_POLY } from '../js/map.js';
import { fitView, worldToScreen, clampView, boundsOf } from '../js/mapview.js';

export function campMap(canvas) {
  const ctx=canvas.getContext('2d');
  let ready=false, zoom=null, autoZoom=1;
  function mapView(w,h,player,goal,route,index) {
    const full=fitView(MAP_BOUNDS,w,h);
    // 처음에는 내 위치와 목적지, 남은 길을 함께 담는다. 수동 확대 시에는 나를 따라간다.
    const points=[[player.x,player.z],[goal.x,goal.z]];
    if (route) for (let i=index;i<route.length;i++) points.push(route[i]);
    const view=fitView(boundsOf(points,24),w,h,{l:20,r:20,t:37,b:16});
    autoZoom=Math.max(1,Math.min(5,view.scale/full.scale));
    if (zoom!==null) {view.cx=player.x;view.cz=player.z;}
    view.scale=full.scale*(zoom??autoZoom);
    return clampView(view,MAP_BOUNDS);
  }
  function marker(view,player,p,text,animal=false) {
    const [mx,my]=worldToScreen(view,p.x,p.z);
    const [px,py]=worldToScreen(view,player.x,player.z);
    const x=Math.max(9,Math.min(view.w-9,mx)),y=Math.max(9,Math.min(view.h-9,my));
    const outside=x!==mx || y!==my;
    if (outside && animal) return;
    ctx.save();
    ctx.translate(x,y);
    ctx.beginPath();
    if (outside) {
      ctx.rotate(Math.atan2(my-y,mx-x));
      ctx.moveTo(7,0);ctx.lineTo(-6,-6);ctx.lineTo(-6,6);ctx.closePath();
    } else ctx.arc(0,0,6,0,Math.PI*2);
    ctx.fillStyle=animal?'#f0c090':'#ffcd68';ctx.fill();
    ctx.strokeStyle='#103f3d';ctx.lineWidth=2.5;ctx.stroke();
    ctx.restore();
    const size=view.w>=250?16:14;
    ctx.font='bold '+size+'px system-ui,"Malgun Gothic",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    const w=Math.min(view.w-6,ctx.measureText(text).width+16),h=size+11;
    const left=Math.max(3,Math.min(view.w-w-3,x-w/2));
    let top=y-h-11;
    if (top<3 || (py<y && py>top-16 && y+11+h<view.h)) top=y+11;
    if (px>left-14 && px<left+w+14 && py>=top-15 && py<=top+h+15) {
      top=py>view.h/2?py-h-17:py+17;
    }
    ctx.beginPath();ctx.roundRect(left,top,w,h,8);
    ctx.fillStyle=animal?'#5b4532':'#103f3d';ctx.fill();
    ctx.strokeStyle=animal?'#fffdf3':'#ffcd68';ctx.lineWidth=1.4;ctx.stroke();
    ctx.fillStyle='#fffdf3';ctx.fillText(text,left+w/2,top+h/2,w-12);
  }
  function pathToGoal(view,player,route,index) {
    ctx.save();
    ctx.lineJoin=ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(...worldToScreen(view,player.x,player.z));
    for (let i=index;i<route.length;i++) ctx.lineTo(...worldToScreen(view,...route[i]));
    ctx.strokeStyle='#103f3d';ctx.lineWidth=7;ctx.stroke();
    ctx.strokeStyle='#ffcd68';ctx.lineWidth=3.5;ctx.stroke();
    ctx.restore();
  }
  function preview(view) {
    ctx.fillStyle='#dce6d3';ctx.fillRect(0,0,view.w,view.h);
    function trace(points,color,closed) {
      ctx.beginPath();
      for (let i=0;i<points.length;i++) {
        const [x,z]=points[i], [sx,sy]=worldToScreen(view,x,z);
        if (i===0) ctx.moveTo(sx,sy);else ctx.lineTo(sx,sy);
      }
      if (closed) {ctx.closePath();ctx.fillStyle=color;ctx.fill();}
      else {ctx.strokeStyle=color;ctx.lineWidth=0.8;ctx.stroke();}
    }
    trace(BOUNDARY,'#a9be98',true);trace(PLAZA_POLY,'#d5c9a6',true);
    trace(LAWN_POLY,'#92af73',true);trace(POND_POLY,'#719ba1',true);
    for (const path of PATHS) trace(path.pts,'#f2e8d0',false);
  }
  return {
    prepare() { if (!ready) ready=prepareMapBase(4); },
    zoom(by) { zoom=Math.min(18,Math.max(1,(zoom??autoZoom)*by)); },
    reset() { zoom=null; },
    draw(player,state,goal,questDay,route,fallback=false,index=0) {
      const w=Math.round(canvas.clientWidth),h=Math.round(canvas.clientHeight);
      if (!w || !h) return;
      const ratio=Math.min(window.devicePixelRatio||1,2);
      const width=Math.round(w*ratio),height=Math.round(h*ratio);
      if (canvas.width!==width || canvas.height!==height) {canvas.width=width;canvas.height=height;}
      ctx.setTransform(width/w,0,0,height/h,0,0);
      const view=mapView(w,h,player,goal,route,index);
      if (ready) drawMapView(ctx,view,{detail:view.scale>.68,labels:w>450 && view.scale>1,u:1.35,layers:'static'});
      else preview(view);
      for (const cell of state.density) {
        const [x,y]=worldToScreen(view,cell.x,cell.z);
        ctx.fillStyle=cell.count>=10?'rgba(198,60,47,.65)':cell.count>=6?'rgba(225,124,42,.62)':'rgba(244,203,61,.55)';
        ctx.fillRect(x,y,64*view.scale,64*view.scale);
      }
      if (route) pathToGoal(view,player,route,index);
      if (fallback) for (const a of state.animals) {
        if (Math.hypot(player.x-a.x,player.z-a.z)<50) marker(view,player,a,({crow:'까마귀',boar:'멧돼지'})[a.type]??'뱀',true);
      }
      marker(view,player,goal,(questDay?questDay+'일차 · ':'')+goal.name);
      drawMapView(ctx,view,{me:player,yaw:player.yaw,layers:'live',u:1.65});
    },
  };
}
