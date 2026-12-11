import { readSettings,saveSettings } from './game-settings.js';

const frameRates=[60,75,90,100,120,144,165,180,200,240,280,300,360,480,500,540];
const resolutions=[600,900,1200,1500,1800,2400];

export function createDisplayPerformance(overlay) {
  const saved=readSettings('display');
  let fps=frameRates.includes(saved.fps) ? saved.fps : 0;
  let resolution=resolutions.includes(saved.resolution) ? saved.resolution : 0;
  let refresh=60, nextPaint=0, started, previous, lastMessage=-1;
  const samples=[];
  const stages=[
    'Sampling browser frame timing',
    'Preparing map textures',
    'Warming the rendering pipeline',
    'Loading equipment graphics',
    'Applying display settings',
  ];
  const offset=Math.floor(Math.random()*3);
  const select=(label,id,auto,options,value,format)=>`<label class="settings-row">${label}<select id="${id}"><option value="0">${auto}</option>${options.map(option=>`<option value="${option}" ${value===option?'selected':''}>${format(option)}</option>`).join('')}</select></label>`;
  return {
    boot(now,prepared) {
      if (started===undefined) started=now;
      if (previous!==undefined && now-started<=1250 && now-previous>=1.5 && now-previous<=50) samples.push(now-previous);
      previous=now;
      const elapsed=now-started;
      if (elapsed>=5000 && prepared) {
        const sorted=samples.sort((a,b)=>a-b);
        const typical=sorted[Math.floor(sorted.length*.25)];
        if (typical) {
          const measured=1000/typical;
          refresh=Math.max(60,frameRates.reduce((best,rate)=>Math.abs(rate-measured)<Math.abs(best-measured)?rate:best));
        }
        overlay.replaceChildren();
        return true;
      }
      const stage=Math.min(4,Math.floor(elapsed/1000));
      if (stage!==lastMessage) {
        lastMessage=stage;
        const message=stage===0 || stage===4 ? stages[stage] : stages[1+(stage-1+offset)%3];
        overlay.innerHTML=`<section class="panel" role="status"><div class="kicker">LASER STRIKE 2</div><h1>Starting up</h1><p class="tagline">${message}…</p><progress max="5" value="${stage+1}" aria-label="Startup progress"></progress></section>`;
      }
      return false;
    },
    markup() {
      return select('Resolution','render-resolution','Auto',resolutions,resolution,w=>`${w} × ${w*.6}`)+
        select('FPS limit','fps-limit',`Auto (~${refresh} FPS)`,frameRates,fps,rate=>`${rate} FPS`);
    },
    change(target) {
      if (target.id==='render-resolution') resolution=Number(target.value);
      else if (target.id==='fps-limit') fps=Number(target.value);
      else return false;
      saveSettings('display',{fps,resolution});
      nextPaint=0;
      return true;
    },
    resize(canvas,defaultWidth) {
      canvas.width=resolution || defaultWidth;
      canvas.height=Math.round(canvas.width*.6);
    },
    canPaint(now) {
      if (!fps) return true;
      if (now+.5<nextPaint) return false;
      const interval=1000/fps;
      nextPaint=nextPaint && now-nextPaint<interval ? nextPaint+interval : now+interval;
      return true;
    },
  };
}
