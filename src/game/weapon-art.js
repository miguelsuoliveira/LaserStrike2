const designs=[
  {body:[[-10,-4],[4,-4],[8,-2],[8,2],[-1,3],[-3,8],[-7,8],[-6,2],[-10,1]],trim:'#ffd978',modules:[[0,-3,6,2],[5,0,2,2]]},
  {body:[[-13,-3],[9,-4],[13,-2],[13,2],[4,3],[2,7],[-2,7],[-2,3],[-13,3]],trim:'#75e8fa',modules:[[-9,-2,3,2],[-4,-2,3,2],[1,-2,3,2],[6,-2,4,2]]},
  {body:[[-15,0],[-10,-3],[-5,-3],[-2,-6],[5,-6],[8,-2],[17,-2],[17,2],[8,2],[5,5],[-3,4],[-6,8],[-9,7],[-7,3],[-15,3]],trim:'#cb9aff',modules:[[-1,-3,7,5],[9,-1,7,2]]},
  {body:[[-13,-4],[-5,-4],[-1,-6],[8,-6],[12,-3],[15,-3],[15,3],[9,4],[4,4],[2,8],[-2,8],[-2,3],[-13,3]],trim:'#68f6b3',modules:[[-2,-4,9,2],[1,-1,8,2],[3,2,6,1],[12,-2,2,4]]},
  {body:[[-17,-3],[-10,-5],[6,-5],[9,-7],[16,-6],[19,-3],[19,4],[14,6],[4,4],[1,8],[-4,8],[-5,4],[-17,4]],trim:'#ffa172',modules:[[6,-3,10,5],[-8,-3,8,2],[15,-5,2,2]]},
  {body:[[-16,-3],[-6,-4],[1,-4],[1,-6],[17,-6],[17,5],[2,5],[-1,4],[-4,8],[-8,7],[-6,3],[-16,4]],trim:'#f5e8ff',modules:[[4,-5,12,2],[4,2,12,2],[-1,-1,5,2]]},
  {body:[[-14,-3],[-7,-4],[-3,-7],[8,-7],[11,-4],[17,-4],[20,-2],[20,3],[15,5],[10,4],[6,7],[-3,7],[-6,4],[-14,3]],trim:'#ff8ae4',modules:[[-2,-4,9,8],[10,-2,9,3],[-10,-2,4,2]]},
  {body:[[-18,-3],[-8,-5],[-5,-7],[4,-7],[8,-4],[19,-4],[21,-2],[21,2],[18,4],[7,4],[4,6],[1,9],[-4,9],[-5,4],[-18,4]],trim:'#85c9ff',modules:[[-11,-2,7,3],[-3,-4,5,6],[4,-2,3,3],[9,-2,3,3],[14,-2,5,3]]},
];

const groundSprites=new Map(), heldSprites=new Map();
export const weaponGlow=item=>(designs[item] || designs[0]).trim;

function weaponOutline(c,points) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (const point of points.slice(1)) c.lineTo(...point);
  c.closePath();
}

function makeWeaponSprite(design,held) {
  const sprite=document.createElement('canvas');
  sprite.width=88;
  sprite.height=48;
  const c=sprite.getContext('2d');
  c.setTransform(2,0,0,2,44,21);
  c.lineJoin='round';
  if (held) {
    for (let i=0;i<design.body.length;i++) {
      const [x,y]=design.body[i];
      const [nextX,nextY]=design.body[(i+1)%design.body.length];
      weaponOutline(c,[[x,y],[nextX,nextY],[nextX+1.4,nextY+3.8],[x+1.4,y+3.8]]);
      c.fillStyle=nextX<x ? '#10171e' : '#19242b';
      c.fill();
      c.strokeStyle='#17222a';
      c.lineWidth=.8;
      c.stroke();
    }
  }

  weaponOutline(c,design.body);
  c.lineWidth=held ? 1.15 : 1.6;
  c.strokeStyle='#11191e';
  c.stroke();
  if (held) {
    const steel=c.createLinearGradient(0,-7,0,7);
    steel.addColorStop(0,'#506271');
    steel.addColorStop(.33,'#2b3741');
    steel.addColorStop(.42,'#1b242e');
    steel.addColorStop(1,'#10171f');
    c.fillStyle=steel;
  } else c.fillStyle='#202a32';
  c.fill();
  c.lineWidth=.55;
  c.strokeStyle=held ? '#6d8392' : '#5a6c76';
  c.stroke();
  for (const [left,top,w,h] of design.modules) {
    c.fillStyle='#1f2c37';
    c.fillRect(left-.6,top-.5,w+1.2,h+1);
    c.shadowColor=design.trim;
    c.shadowBlur=held ? 8 : 10;
    c.fillStyle=design.trim;
    c.fillRect(left,top,w,h);
    c.shadowBlur=0;
    c.fillStyle='#ffffff88';
    c.fillRect(left,top,w,Math.min(.7,h));
    if (held) {
      c.fillStyle='#00000062';
      c.fillRect(left,top+h-.65,w,.65);
    }
  }
  return sprite;
}

export function paintWeapon(c,item,x=0,y=0,scale=1,held=false) {
  const design=designs[item] || designs[0];
  const sprites=held ? heldSprites : groundSprites;
  if (!sprites.has(design)) sprites.set(design,makeWeaponSprite(design,held));
  c.drawImage(sprites.get(design),x-22*scale,y-10.5*scale,44*scale,24*scale);
}
