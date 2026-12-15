import { distance, move } from './arena.js';
import { boostedSpeed,movementSpeed } from './match.js';

const turnDelta=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
const travelLimit=(actor,ms)=>Math.max(65,24+boostedSpeed(actor)*Math.max(0,ms)/1000);

export function createLanMotion() {
  let target, rendered, receivedAt=0;
  let history=[], clockOffset=Infinity, spacing=55, jitter=0, previousArrival=0, localSpeed=0, timeline=-Infinity;
  let extrapolating=false, correctionTime=0, previousFrame=-Infinity;

  function receive(view, now=performance.now()) {
    const reset=!rendered || !target || !view || target.round!==view.round ||
      target.actors.length!==view.actors.length || (view.phase==='buy' && target.phase==='results');
    const buffer=Number.isFinite(view?.serverTime);
    if (reset) {
      rendered=view?.actors.map(actor=>({...actor}));
      history=[];
      clockOffset=Infinity;
      spacing=55;
      jitter=0;
      extrapolating=false;
      correctionTime=0;
      previousFrame=-Infinity;
      previousArrival=0;
      localSpeed=0;
      timeline=-Infinity;
    }
    // Lobby and buy updates arrive less often than live snapshots.
    if (buffer && view.phase==='active') {
      clockOffset=Math.min(clockOffset,now-view.serverTime);
      const time=view.worldTime ?? view.serverTime;
      if (!history.length || time>history.at(-1).time) {
        if (previousArrival) {
          const arrivalGap=Math.min(250,now-previousArrival);
          const worldGap=time-history.at(-1).time;
          spacing=spacing*.88+arrivalGap*.12;
          jitter=jitter*.85+Math.min(120,Math.abs(arrivalGap-worldGap))*.15;
        }
        previousArrival=now;
        history.push({time,actors:view.actors.map(({x,y,angle,hp})=>({x,y,angle,hp}))});
        if (history.length>8) history.shift();
      }
    }
    if (!reset) {
      view.actors.forEach((actor,index)=>{
        const previous=rendered[index];
        const {x,y,angle}=previous;
        const remote=buffer && actor!==view.player;
        const before=remote ? target.actors[index] : previous;
        const elapsed=(view.worldTime ?? view.serverTime)-(target.worldTime ?? target.serverTime);
        const limit=remote && Number.isFinite(elapsed) ? travelLimit(actor,elapsed) : 65;
        const resetPose=previous.hp!==actor.hp && (!previous.hp || !actor.hp) || distance(actor,before)>limit;
        Object.assign(previous,actor);
        if (!resetPose) Object.assign(previous,{x,y,angle});
      });
    }
    target=view;
    receivedAt=now;
  }

  function frame(now, dt, command) {
    if (!target) return null;
    const blend=1-Math.exp(-dt*20);
    const active=target.phase==='active';
    const actors=target.actors;
    const playerIndex=actors.indexOf(target.player);
    const snapshotAge=Math.max(0,now-receivedAt)/1000;
    const buffered=active && history.length>0;
    const expected=now-clockOffset-Math.max(95,Math.min(230,spacing*1.7+jitter*2.4));
    if (buffered) {
      const advance=Number.isFinite(previousFrame) ? Math.max(0,now-previousFrame) : dt*1000;
      const rate=Math.max(.65,Math.min(1.35,1+(expected-timeline-advance)/160));
      timeline=Number.isFinite(timeline) ? timeline+advance*rate : expected;
    }
    previousFrame=now;
    const renderTime=timeline;
    while (history.length>2 && history[1].time<=renderTime) history.shift();
    const [older,newer]=history;
    const wasExtrapolating=extrapolating;
    extrapolating=Boolean(newer && renderTime>newer.time);
    correctionTime=wasExtrapolating && !extrapolating ? .12 : Math.max(0,correctionTime-dt);
    const fraction=newer ? Math.max(0,Math.min(1,(renderTime-older.time)/(newer.time-older.time))) : 0;
    for (let index=0;index<actors.length;index++) {
      const a=actors[index], pose=rendered[index];
      pose.reload=Math.max(0,(a.reload || 0)-snapshotAge);
      if (!a.hp) continue;
      let desired=a;
      if (buffered && index===playerIndex) {
        const length=Math.hypot(command.dx,command.dy);
        const speed=movementSpeed(a);
        localSpeed=Math.min(localSpeed,speed);
        localSpeed+=((length?speed:0)-localSpeed)*Math.min(1,dt*16);
        if (length) move(pose,command.dx/length*localSpeed*dt,command.dy/length*localSpeed*dt,target.arena);
        let errorX=a.x-pose.x, errorY=a.y-pose.y;
        if (length) {
          const dx=command.dx/length, dy=command.dy/length;
          const behind=Math.min(22,Math.max(0,-(errorX*dx+errorY*dy)));
          errorX+=dx*behind;
          errorY+=dy*behind;
        }
        const weight=1-Math.exp(-dt*(length?9:12));
        if (Math.abs(errorX)+Math.abs(errorY)>.3) move(pose,errorX*weight,errorY*weight,target.arena);
        pose.angle=Math.atan2(command.y-pose.y,command.x-pose.x);
        continue;
      }
      if (buffered) {
        const from=older.actors[index], to=newer?.actors[index] || from;
        if (from.hp && to.hp && distance(from,to)<=travelLimit(a,newer ? newer.time-older.time : 0)) {
          const sample={x:from.x+(to.x-from.x)*fraction,y:from.y+(to.y-from.y)*fraction};
          if (extrapolating) {
            const extra=Math.min(80,renderTime-newer.time)/(newer.time-older.time);
            move(sample,(to.x-from.x)*extra,(to.y-from.y)*extra,target.arena);
          }
          const weight=1-Math.exp(-dt*38)*Math.min(1,correctionTime/.1);
          pose.x+=(sample.x-pose.x)*weight;
          pose.y+=(sample.y-pose.y)*weight;
          pose.angle+=turnDelta(pose.angle,from.angle+turnDelta(from.angle,to.angle)*fraction)*weight;
          continue;
        }
      }
      if (active && index===playerIndex) {
        const length=Math.hypot(command.dx,command.dy);
        const ahead=Math.min(.085,Math.max(0,(now-receivedAt)/1000)+.022);
        if (length) {
          desired={x:a.x,y:a.y};
          move(desired,command.dx/length*movementSpeed(a)*ahead,command.dy/length*movementSpeed(a)*ahead,target.arena);
        }
        pose.angle=Math.atan2(command.y-pose.y,command.x-pose.x);
      } else {
        pose.angle+=turnDelta(pose.angle,a.angle)*blend;
      }
      pose.x+=(desired.x-pose.x)*blend;
      pose.y+=(desired.y-pose.y)*blend;
    }
    const actor = reference => reference ? rendered[actors.indexOf(reference)] : undefined;
    return Object.assign(Object.create(Object.getPrototypeOf(target)),target,{
      shotTime:buffered ? Math.max(older.time,Math.min(renderTime,newer?.time ?? older.time)) : undefined,
      actors:rendered,
      traces:(target.traces || []).filter(trace=>trace.life>snapshotAge).map(trace=>({...trace,life:trace.life-snapshotAge})),
      dashes:(target.dashes || []).filter(dash=>dash.life>snapshotAge).map(dash=>({...dash,life:dash.life-snapshotAge})),
      player:rendered[playerIndex],
      feedback:{...target.feedback,
        hurtTime:Math.max(0,(target.feedback?.hurtTime || 0)-snapshotAge),
        marker:Math.max(0,(target.feedback?.marker || 0)-snapshotAge),
        killMarker:Math.max(0,(target.feedback?.killMarker || 0)-snapshotAge),
        time:Math.max(0,(target.feedback?.time || 0)-snapshotAge)},
      objective:{...target.objective,actor:actor(target.objective.actor),carrier:actor(target.objective.carrier)},
    });
  }

  return {receive,frame};
}
