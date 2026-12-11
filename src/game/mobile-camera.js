import { width,height,radius,mapScale } from './arena.js';

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const edgeReveal=155;

export function mobileCamera(player, aspect, shortSide=390) {
  const widest=Math.min(width,height*aspect);
  const phoneWidth=Math.min(widest,aspect>=1 ? 490 : 680*aspect);
  const zoomOut=clamp((shortSide-390)/(960-390),0,1);
  const desired=phoneWidth+(widest-phoneWidth)*zoomOut;
  const tabletBlend=clamp((shortSide-500)/(720-500),0,1);
  const tabletWidth=Math.min(desired,widest*.7);
  const w=desired+(tabletWidth-desired)*tabletBlend;
  const h=w/aspect;
  return {
    x:clamp(player.x-w/2,-edgeReveal,width-w+edgeReveal),
    y:clamp(player.y-h/2,-edgeReveal,height-h+edgeReveal),
    w,h,
  };
}

export function desktopCamera(player,aspect=width/height) {
  const zoom=player ? .74/mapScale : 1;
  const w=Math.max(width*zoom,height*zoom*aspect), h=w/aspect;
  const follow=(position,arenaSize,viewSize)=>{
    const center=(arenaSize-viewSize)/2;
    if (!player) return center;
    const reveal=Math.max(edgeReveal,-center);
    const first=-reveal, last=arenaSize-viewSize+reveal;
    const progress=clamp((position-radius)/(arenaSize-radius*2),0,1);
    const centered=clamp(position-viewSize/2,first,last);
    return (first+(last-first)*progress)*.6+centered*.4;
  };
  return {x:follow(player?.x,width,w),y:follow(player?.y,height,h),w,h,desktop:true};
}

export function offscreenObjective(camera, objective) {
  const site=objective?.site || objective?.dropped;
  if (!camera || !site) return null;
  const x=(site.x-camera.x)/camera.w, y=(site.y-camera.y)/camera.h;
  if (x>=0 && x<=1 && y>=0 && y<=1) return null;
  const dx=x-.5, dy=y-.5;
  const scale=1/Math.max(Math.abs(dx)/.17,Math.abs(dy)/.26);
  return {x:.5+dx*scale,y:.5+dy*scale,angle:Math.atan2(dy*camera.h,dx*camera.w),
    text:objective.site?'Bomb has been planted':'Relay dropped'};
}

export function mapPointer(canvas,event,camera) {
  const r=canvas.getBoundingClientRect();
  const view=camera || {x:0,y:0,w:width,h:height};
  return {x:view.x+(event.clientX-r.left)*view.w/r.width,y:view.y+(event.clientY-r.top)*view.h/r.height};
}
