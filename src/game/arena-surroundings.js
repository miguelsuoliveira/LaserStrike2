import { width,height } from './arena.js';

const padding=460;
let cachedDistrict;

function randomFor(key) {
  let seed=1;
  for (const letter of key) seed=Math.imul(seed,31)+letter.charCodeAt(0)|0;
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)|0;
    return (seed>>>0)/4294967296;
  };
}

function tree(c,x,y,size) {
  c.fillStyle='#182a26aa';
  c.beginPath();
  c.ellipse(x+6,y+7,size,size*.8,0,0,Math.PI*2);
  c.fill();
  for (const [dx,dy,r,color] of [[0,0,1,'#234136'],[-.38,-.16,.65,'#355d45'],[.3,-.25,.62,'#477354'],[0,.25,.48,'#39674c']]) {
    c.fillStyle=color;
    c.beginPath();
    c.arc(x+dx*size,y+dy*size,r*size,0,Math.PI*2);
    c.fill();
  }
}

function foodStall(c,x,y,color,angle) {
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  c.fillStyle='#1f2827';
  c.fillRect(-21,-13,46,34);
  c.fillStyle='#8c654a';
  c.fillRect(-20,-14,40,27);
  c.fillStyle='#c19a6c';
  c.fillRect(-18,10,36,7);
  for (let i=0;i<6;i++) {
    c.fillStyle=i%2 ? '#f0d7ab' : color;
    c.fillRect(-22+i*7.3,-16,7.3,25);
  }
  c.fillStyle='#504036';
  c.fillRect(-22,8,44,2);
  c.fillStyle='#f8c677';
  for (const dx of [-13,-5,4,12]) c.fillRect(dx,12,4,2);
  c.restore();
}

function district(arena) {
  if (cachedDistrict?.id===arena.id) return cachedDistrict.texture;
  const texture=document.createElement('canvas');
  const districtWidth=width+padding*2, districtHeight=height+padding*2;
  const scale=.5;
  texture.width=Math.round(districtWidth*scale);
  texture.height=Math.round(districtHeight*scale);
  const c=texture.getContext('2d',{alpha:false});
  c.scale(scale,scale);
  c.translate(padding,padding);
  const random=randomFor(arena.id);
  c.fillStyle='#374d40';
  c.fillRect(-padding,-padding,districtWidth,districtHeight);
  c.fillStyle='#465449';
  c.fillRect(-202,-202,width+404,height+404);
  c.fillStyle='#586059';
  c.fillRect(-157,-157,width+314,height+314);
  c.fillStyle='#222a2e';
  c.fillRect(-126,-126,width+252,height+252);
  c.strokeStyle='#7f8275';
  c.lineWidth=2;
  c.setLineDash([25,22]);
  c.strokeRect(-92,-92,width+184,height+184);
  c.setLineDash([]);
  c.fillStyle='#77776b';
  c.fillRect(-57,-57,width+114,height+114);
  c.fillStyle='#606359';
  c.fillRect(-52,-52,width+104,height+104);
  const colors=['#b45047','#4c8f89','#a1669c','#c68c45'];
  for (const [x,y,length,angle] of [[0,0,width,0],[width,0,height,Math.PI/2],[width,height,width,Math.PI],[0,height,height,-Math.PI/2]]) {
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    for (let offset=33;offset<length-24;offset+=58) {
      const along=offset+Math.round(random()*14-7);
      if (random()<.58) foodStall(c,along,-30,colors[Math.floor(random()*colors.length)],Math.PI);
      else tree(c,along,-30,11+random()*5);
      tree(c,along,-155-random()*22,15+random()*11);
      if (random()<.48) tree(c,along+15,-215-random()*90,13+random()*13);
      if (offset%3===0) {
        foodStall(c,along,-139,colors[Math.floor(random()*colors.length)],0);
      } else {
        c.fillStyle='#7f806b';
        c.fillRect(along-11,-149,22,17);
        c.fillStyle='#423b35';
        c.fillRect(along-8,-146,16,5);
        c.fillRect(along-8,-137,16,3);
      }
      if (random()<.7) {
        const far=-248-random()*80;
        c.fillStyle='#242f2f';
        c.fillRect(along-20,far-15,44,32);
        c.fillStyle=random()<.5 ? '#686353' : '#596d66';
        c.fillRect(along-23,far-18,44,31);
        c.fillStyle='#938873';
        c.fillRect(along-20,far-16,38,3);
      }
    }
    for (const offset of [102,length-102]) {
      c.fillStyle='#b9b9a2';
      for (let stripe=0;stripe<4;stripe++) c.fillRect(offset+stripe*8,-118,4,52);
    }
    c.restore();
  }
  c.fillStyle='#17223845';
  c.fillRect(-padding,-padding,districtWidth,districtHeight);
  cachedDistrict={id:arena.id,texture};
  return texture;
}

export function paintSurroundings(c,arena,view) {
  c.fillStyle='#23343a';
  c.fillRect(view.x,view.y,view.w,view.h);
  const x=Math.max(-padding,view.x), y=Math.max(-padding,view.y);
  const w=Math.min(width+padding,view.x+view.w)-x;
  const h=Math.min(height+padding,view.y+view.h)-y;
  if (w<=0 || h<=0) return;
  const texture=district(arena);
  const sx=texture.width/(width+padding*2), sy=texture.height/(height+padding*2);
  c.drawImage(texture,(x+padding)*sx,(y+padding)*sy,w*sx,h*sy,x,y,w,h);
}

let barricades;
function makeBarricades(c) {
  for (const [x,y,length,angle] of [[0,0,width,0],[width,0,height,Math.PI/2],[width,height,width,Math.PI],[0,height,height,-Math.PI/2]]) {
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    c.fillStyle='#1d2829';
    c.fillRect(0,-6,length,10);
    c.fillStyle='#ae8350';
    c.fillRect(0,-4,length,3);
    for (let n=6;n<length;n+=27) {
      c.fillStyle='#e3ae63';
      c.fillRect(n,-5,12,5);
      c.fillStyle='#353b3b';
      c.fillRect(n-3,-8,5,13);
    }
    c.restore();
  }
}

export function paintBarricades(c) {
  if (!barricades) {
    barricades=document.createElement('canvas');
    barricades.width=width+20;
    barricades.height=height+20;
    const art=barricades.getContext('2d');
    art.translate(10,10);
    makeBarricades(art);
  }
  c.drawImage(barricades,-10,-10);
}
