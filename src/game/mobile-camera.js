import { width,height } from './arena.js';

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));

export function mobileCamera(player, aspect, shortSide=390) {
  const widest=Math.min(width,height*aspect);
  const phoneWidth=Math.min(widest,aspect>=1 ? 490 : 680*aspect);
  const zoomOut=clamp((shortSide-390)/(960-390),0,1);
  const w=phoneWidth+(widest-phoneWidth)*zoomOut;
  const h=w/aspect;
  return {
    x:clamp(player.x-w/2,0,width-w),
    y:clamp(player.y-h/2,0,height-h),
    w,h,
  };
}

export function desktopCamera(player) {
  const w=width*.88, h=height*.88;
  return {x:clamp(player.x-w/2,0,width-w),y:clamp(player.y-h/2,0,height-h),w,h,desktop:true};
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
