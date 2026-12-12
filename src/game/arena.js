export const mapScale=1.4;
export const width = 1680, height = 1008, radius = 13;
export const runSpeed = 175;
export const sides = ['Liberals', 'Counter Liberals'];
export const colors = ['#ffa465', '#6db6ff'];
// Layout coordinates are in world units. Round structures use center and radius.
const rectangles=(material,boxes)=>boxes.map(box=>[...box,material]);
const circles=(material,posts)=>posts.map(([x,y,r=22])=>[x-r,y-r,2*r,2*r,material]);
const brick=boxes=>rectangles('brick',boxes);
const glass=boxes=>rectangles('glass',boxes);
const pillars=posts=>circles('pillar',posts);
function makeMap(id,name,palette,positions,walls,spawn,patrol) {
  return {id,name,palette,walls,spawn,
    sites:positions.map(([x,y],i)=>({x,y,name:i?'B':'A'})),
    patrol:patrol.map(([x,y])=>({x,y})),
  };
}

export const arenas=[
  makeMap('harbor','Port Meridian',[89,71,54],[[1252,206],[840,690]],[
    ...brick([[240,130,165,25],[290,750,142,24],[533,275,29,144],[495,610,137,24],[725,475,130,25],
      [965,361,140,28],[959,685,29,149],[1280,325,128,26],[1350,616,25,142],[1460,153,132,22],[1430,849,138,26]]),
    ...glass([[365,412,115,16],[661,163,120,16],[722,767,18,115],[1077,527,125,17],[1180,889,115,17],[1380,481,105,17]]),
    ...pillars([[252,334],[229,611],[435,530],[612,499],[645,920],[859,260],[896,603],[1006,139],[1185,411],[1217,701],[1528,723]]),
  ],[[90,504],[1515,504]],[[150,436],[370,205],[451,874],[655,370],[640,705],[820,580],[1080,760],[1150,265],[1290,536],[1460,831]]),
  makeMap('glass','Glassworks',[65,82,88],[[795,160],[1316,657]],[
    ...glass([[237,216,185,18],[335,493,18,160],[501,741,185,20],[610,262,18,183],[697,116,43,17],
      [828,418,180,22],[984,606,20,145],[1118,238,165,18],[1240,549,142,20],[1400,378,18,112]]),
    ...pillars([[270,385],[459,570],[505,320],[790,535],[800,819],[966,180],[1160,456],[1165,803],[1450,620]]),
    ...brick([[227,795,148,31],[529,501,121,35],[902,872,187,27],[1396,795,27,118]]),
  ],[[90,504],[1515,763]],[[160,390],[332,307],[434,704],[555,634],[713,355],[782,654],[1071,368],[1131,643],[1274,870],[1490,552]]),
  makeMap('canal','Canal Bazaar',[86,77,54],[[413,210],[1232,795]],[
    ...circles('tree',[[270,205,28],[349,317,27],[479,155,25],[487,552,32],[601,744,32],[772,310,28],
      [906,538,32],[1060,155,26],[1113,651,30],[1280,268,28],[1382,818,29],[1493,365,31]]),
    ...rectangles('stall',[[252,510,132,35],[305,770,123,40],[545,326,144,36],[706,541,40,120],
      [864,765,162,36],[1080,370,135,38],[1308,467,39,131],[1190,882,132,34],[1454,630,111,36]]),
    ...brick([[550,115,159,27],[801,896,190,25],[999,232,25,114],[1390,170,135,26]]),
  ],[[90,658],[1515,487]],[[166,570],[288,605],[396,132],[505,685],[653,445],[828,662],[966,425],[1110,829],[1221,329],[1410,709]]),
  makeMap('observatory','Night Observatory',[60,63,88],[[910,828],[1365,207]],[
    ...circles('dish',[[308,266,35],[571,164,43],[686,601,37],[833,315,38],[1044,554,38],[1240,793,37],[1505,377,33]]),
    ...rectangles('equipment',[[230,564,160,29],[435,428,32,151],[502,756,170,34],[695,447,159,32],
      [827,741,155,26],[1001,173,189,33],[1148,396,32,139],[1308,279,145,27],[1253,593,126,33]]),
    ...glass([[320,770,17,115],[539,296,145,17],[979,660,113,18],[1428,503,17,115]]),
  ],[[90,448],[1515,742]],[[169,605],[333,382],[438,705],[625,512],[755,194],[810,850],[947,435],[1098,766],[1280,181],[1460,826]]),
  makeMap('depot','Ash Depot',[93,66,57],[[490,815],[1029,179]],[
    ...rectangles('scrap',[[230,323,152,34],[370,551,34,144],[442,731,121,30],[563,399,165,31],
      [632,856,164,38],[787,596,36,140],[866,323,138,34],[959,240,136,28],[1118,459,181,34],
      [1253,759,34,130],[1393,295,160,37]]),
    ...brick([[237,741,38,116],[466,149,186,27],[709,257,31,104],[1153,140,184,26],[1420,731,151,31]]),
    ...pillars([[304,462,29],[467,306,25],[565,618,25],[904,805,32],[1000,582,24],[1200,634,29],[1467,617,23]]),
  ],[[90,504],[1515,504]],[[169,408],[299,624],[399,830],[550,545],[618,241],[855,452],[975,736],[1134,320],[1359,580],[1450,837]]),
];
export const {sites,walls,spawn}=arenas[0];
export const arenaFor=id=>arenas.find(arena=>arena.id===id) || arenas[0];
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const roundObstacle=material=>material==='pillar' || material==='tree' || material==='dish';
export function clear(x, y, r = radius, arena=arenas[0]) {
  return x >= r && x <= width-r && y >= r && y <= height-r &&
    arena.walls.every(([a,b,w,h,material]) => roundObstacle(material) ?
      Math.hypot(x-a-w/2,y-b-h/2)>=r+w/2 :
      x+r <= a || x-r >= a+w || y+r <= b || y-r >= b+h);
}

export function move(actor, dx, dy, arena) {
  if (clear(actor.x + dx, actor.y,radius,arena)) actor.x += dx;
  if (clear(actor.x, actor.y + dy,radius,arena)) actor.y += dy;
}

function castWalls(x,y,dx,dy,max,arena) {
  let limit = max, reflectX=false, reflectY=false, normal=null;
  const endX=x+dx*max, endY=y+dy*max;
  const minX=Math.min(x,endX)-1e-8, maxX=Math.max(x,endX)+1e-8;
  const minY=Math.min(y,endY)-1e-8, maxY=Math.max(y,endY)+1e-8;
  for (const [a,b,w,h,material] of arena.walls) {
    if (a>maxX || a+w<minX || b>maxY || b+h<minY) continue;
    if (roundObstacle(material)) {
      const ox=x-a-w/2, oy=y-b-h/2;
      const along=ox*dx+oy*dy;
      const discriminant=along*along-ox*ox-oy*oy+w*w/4;
      if (discriminant<0) continue;
      const root=Math.sqrt(discriminant);
      const start=-along-root;
      if (start<0 || start>limit) continue;
      limit=start;
      normal={x:(ox+dx*start)/(w/2),y:(oy+dy*start)/(w/2)};
      reflectX=reflectY=false;
      continue;
    }
    if ((!dx && (x < a || x > a+w)) || (!dy && (y < b || y > b+h))) continue;
    const enterX=dx ? ((dx>0 ? a : a+w)-x)/dx : -Infinity;
    const exitX=dx ? ((dx>0 ? a+w : a)-x)/dx : Infinity;
    const enterY=dy ? ((dy>0 ? b : b+h)-y)/dy : -Infinity;
    const exitY=dy ? ((dy>0 ? b+h : b)-y)/dy : Infinity;
    const start=Math.max(enterX,enterY,0);
    if (start>limit || start>Math.min(exitX,exitY)) continue;
    if (start<limit) {reflectX=false;reflectY=false;normal=null;}
    limit=start;
    reflectX ||= enterX>=enterY-1e-9;
    reflectY ||= enterY>=enterX-1e-9;
  }
  return {limit,reflectX,reflectY,normal};
}

export function wallDistance(x,y,dx,dy,max,arena=arenas[0]) {
  return castWalls(x,y,dx,dy,max,arena).limit;
}

export function laserPath(x,y,angle,range,arena=arenas[0]) {
  const points=[{x,y}];
  let dx=Math.cos(angle), dy=Math.sin(angle);
  const epsilon=1e-6;
  // Bound repeated zero-distance contacts where wall faces meet.
  const segmentLimit=24;
  for (let remaining=range; remaining>epsilon && points.length<=segmentLimit;) {
    const edgeX=dx>0 ? (width-x)/dx : dx<0 ? -x/dx : Infinity;
    const edgeY=dy>0 ? (height-y)/dy : dy<0 ? -y/dy : Infinity;
    const {limit,reflectX,reflectY,normal}=castWalls(x,y,dx,dy,Math.min(remaining,edgeX,edgeY),arena);
    x+=dx*limit;
    y+=dy*limit;
    points.push({x,y});
    remaining-=limit;
    if (remaining<=epsilon) break;
    if (normal) {
      const projection=2*(dx*normal.x+dy*normal.y);
      dx-=projection*normal.x;
      dy-=projection*normal.y;
    }
    if (reflectX || Math.abs(limit-edgeX)<epsilon) dx=-dx;
    if (reflectY || Math.abs(limit-edgeY)<epsilon) dy=-dy;
    // Step clear of the contact surface before tracing the reflected ray.
    x+=dx*epsilon;
    y+=dy*epsilon;
    remaining-=epsilon;
  }
  return points;
}

const bankFaces=new WeakMap();
function reflectionFaces(arena) {
  const cached=bankFaces.get(arena);
  if (cached?.walls===arena.walls) return cached.faces;
  const faces=[[0,0,height,false,1],[width,0,height,false,-1],
    [0,0,width,true,1],[height,0,width,true,-1]];
  for (const [x,y,w,h,material] of arena.walls) {
    if (roundObstacle(material)) continue;
    faces.push([x,y,y+h,false,-1],[x+w,y,y+h,false,1],
      [y,x,x+w,true,-1],[y+h,x,x+w,true,1]);
  }
  bankFaces.set(arena,{walls:arena.walls,faces});
  return faces;
}

export function bankShot(from,to,range,arena) {
  if (distance(from,to)>=range) return null;
  let best=null, shortest=range;
  for (const [edge,min,max,horizontal,side] of reflectionFaces(arena)) {
    const start=horizontal ? from.y : from.x;
    const target=horizontal ? to.y : to.x;
    if ((start-edge)*side<=0 || (target-edge)*side<=0) continue;
    const across=horizontal ? from.x : from.y;
    const targetAcross=horizontal ? to.x : to.y;
    const normal=2*edge-target-start, parallel=targetAcross-across;
    const length=Math.hypot(normal,parallel);
    if (length>=shortest) continue;
    const bounce=across+parallel*(edge-start)/normal;
    if (bounce<=min || bounce>=max) continue;
    const angle=horizontal ? Math.atan2(normal,parallel) : Math.atan2(parallel,normal);
    const [,contact,exit]=laserPath(from.x,from.y,angle,length,arena);
    if (!exit || distance(contact,horizontal ? {x:bounce,y:edge} : {x:edge,y:bounce})>1e-4 ||
        distance(exit,to)>1e-4) continue;
    best=angle;
    shortest=length;
  }
  return best;
}

export function visible(a,b,arena) {
  const d = distance(a,b);
  return !d || wallDistance(a.x,a.y,(b.x-a.x)/d,(b.y-a.y)/d,d+1,arena) > d;
}

const step = 24;
const columns = width / step, rows = height / step;
const nodes = Array.from({length:columns*rows}, (_,i) => ({ x: i%columns*step+12, y: Math.floor(i/columns)*step+12 }));
const navigation=new WeakMap();
export function warmNavigation(arena) {neighborsFor(arena);}
function neighborsFor(arena) {
  if (!navigation.has(arena)) {
    const open=nodes.map(node=>clear(node.x,node.y,radius+2,arena));
    navigation.set(arena,nodes.map((_,i)=>open[i] ?
      [i%columns ? i-1 : -1, i%columns<columns-1 ? i+1 : -1, i-columns,i+columns].filter(j=>
        open[j] && clear((nodes[i].x+nodes[j].x)/2,(nodes[i].y+nodes[j].y)/2,radius+2,arena)) : []));
  }
  return navigation.get(arena);
}
function nearest(point,neighbors,arena,canConnect) {
  const col=Math.max(0,Math.min(columns-1,Math.floor(point.x/step)));
  const row=Math.max(0,Math.min(rows-1,Math.floor(point.y/step)));
  const closest=row*columns+col;
  const connects=node=>(!canConnect || canConnect(node)) && visible(point,node,arena);
  if (neighbors[closest].length && connects(nodes[closest])) return closest;
  let best = Infinity, index = -1;
  for (let i=0;i<nodes.length;i++) {
    if (!neighbors[i].length) continue;
    const dx=point.x-nodes[i].x, dy=point.y-nodes[i].y;
    const d=dx*dx+dy*dy;
    if (d >= best || !connects(nodes[i])) continue;
    best = d;
    index = i;
  }
  return index;
}
export function route(from,to,arena=arenas[0],canTravel) {
  const neighbors=neighborsFor(arena);
  const start=nearest(from,neighbors,arena,canTravel && (point=>canTravel(from,point)));
  const end=nearest(to,neighbors,arena,canTravel && (point=>canTravel(point,to)));
  if (start < 0 || end < 0) return [];
  const prev = new Int16Array(nodes.length).fill(-1);
  const queue = [start];
  prev[start] = start;
  for (let i=0;i<queue.length && prev[end]<0;i++) {
    for (const j of neighbors[queue[i]]) {
      if (prev[j]>=0 || (canTravel && !canTravel(nodes[queue[i]],nodes[j]))) continue;
      prev[j] = queue[i];
      queue.push(j);
    }
  }
  if (prev[end] < 0) return [];
  const path = [to];
  for (let i=end;i!==start;i=prev[i]) path.push(nodes[i]);
  path.push(nodes[start]);
  return path.reverse();
}
