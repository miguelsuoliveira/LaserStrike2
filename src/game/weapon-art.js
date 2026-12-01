const designs=[
  {body:[[-10,-4],[4,-4],[8,-2],[8,2],[-1,3],[-3,8],[-7,8],[-6,2],[-10,1]],trim:'#ffd978',modules:[[0,-3,6,2],[5,0,2,2]]},
  {body:[[-13,-3],[9,-4],[13,-2],[13,2],[4,3],[2,7],[-2,7],[-2,3],[-13,3]],trim:'#75e8fa',modules:[[-9,-2,3,2],[-4,-2,3,2],[1,-2,3,2],[6,-2,4,2]]},
  {body:[[-15,0],[-10,-3],[-5,-3],[-2,-6],[5,-6],[8,-2],[17,-2],[17,2],[8,2],[5,5],[-3,4],[-6,8],[-9,7],[-7,3],[-15,3]],trim:'#cb9aff',modules:[[-1,-3,7,5],[9,-1,7,2]]},
  {body:[[-13,-4],[-5,-4],[-1,-6],[8,-6],[12,-3],[15,-3],[15,3],[9,4],[4,4],[2,8],[-2,8],[-2,3],[-13,3]],trim:'#68f6b3',modules:[[-2,-4,9,2],[1,-1,8,2],[3,2,6,1],[12,-2,2,4]]},
  {body:[[-17,-3],[-10,-5],[6,-5],[9,-7],[16,-6],[19,-3],[19,4],[14,6],[4,4],[1,8],[-4,8],[-5,4],[-17,4]],trim:'#ffa172',modules:[[6,-3,10,5],[-8,-3,8,2],[15,-5,2,2]]},
  {body:[[-16,-3],[-6,-4],[1,-4],[1,-6],[17,-6],[17,5],[2,5],[-1,4],[-4,8],[-8,7],[-6,3],[-16,4]],trim:'#f5e8ff',modules:[[4,-5,12,2],[4,2,12,2],[-1,-1,5,2]]},
  {body:[[-14,-3],[-7,-4],[-3,-7],[8,-7],[11,-4],[17,-4],[20,-2],[20,3],[15,5],[10,4],[6,7],[-3,7],[-6,4],[-14,3]],trim:'#ff8ae4',modules:[[-2,-4,9,8],[10,-2,9,3],[-10,-2,4,2]]},
];

const sprites=new Map();
export function paintWeapon(c,item,x=0,y=0,scale=1) {
  const design=designs[item] || designs[0];
  if (!sprites.has(design)) {
    const sprite=document.createElement('canvas');
    sprite.width=88;
    sprite.height=40;
    const art=sprite.getContext('2d');
    art.setTransform(2,0,0,2,44,20);
    art.beginPath();
    art.moveTo(...design.body[0]);
    for (const point of design.body.slice(1)) art.lineTo(...point);
    art.closePath();
    art.lineJoin='round';
    art.lineWidth=1.6;
    art.strokeStyle='#11191e';
    art.stroke();
    art.fillStyle='#52646e';
    art.fill();
    art.lineWidth=.55;
    art.strokeStyle='#a5bbc4';
    art.stroke();
    for (const [left,top,w,h] of design.modules) {
      art.fillStyle='#1f2c37';
      art.fillRect(left-.6,top-.5,w+1.2,h+1);
      art.fillStyle=design.trim;
      art.fillRect(left,top,w,h);
      art.fillStyle='#ffffff88';
      art.fillRect(left,top,w,Math.min(.7,h));
    }
    sprites.set(design,sprite);
  }
  c.drawImage(sprites.get(design),x-22*scale,y-10*scale,44*scale,20*scale);
}
