export const width = 1200, height = 720, radius = 13;
export const runSpeed = 175;
export const sides = ['Liberals', 'Counter Liberals'];
export const colors = ['#ffa465', '#6db6ff'];
export const sites = [{ x: 894, y: 147, name: 'A' }, { x: 894, y: 569, name: 'B' }];
export const walls = [
  [180,115,180,115], [180,490,180,115], [405,0,130,105], [405,615,130,105],
  [385,270,130,180], [600,165,105,115], [600,440,105,115], [557,326,90,68],
  [770,0,300,65], [770,655,300,65], [800,280,180,160], [1020,196,180,65],
  [1020,459,180,65], [740,115,47,52], [740,553,47,52],
];
export const spawn = [[64, 360], [1082, 360]];
const makeMap=(id,name,palette,positions,walls,spawn)=>({
  id,name,palette,walls,spawn,
  sites:positions.map(([x,y],i)=>({x,y,name:i?'B':'A'})),
});
export const arenas=[
  {id:'harbor',name:'Port Meridian',palette:[89,71,54],sites,walls,spawn},
  makeMap('glass','Glassworks',[65,82,88],[[570,105],[940,470]],[
    [178,176,141,116],[178,447,150,92],[394,62,92,190],[399,447,94,192],
    [540,258,118,167],[765,142,150,75],[780,517,168,86],[1000,265,101,124],
  ],[[64,360],[1082,545]]),
  makeMap('canal','Canal Bazaar',[86,77,54],[[295,150],[880,567]],[
    [160,272,200,65],[274,426,105,127],[454,74,95,129],[462,511,105,121],
    [475,319,205,78],[746,120,93,213],[772,412,153,65],[992,150,102,98],[974,538,119,91],
  ],[[64,470],[1082,348]]),
  makeMap('observatory','Night Observatory',[60,63,88],[[650,592],[975,148]],[
    [168,102,154,110],[181,515,159,97],[379,253,121,218],[554,84,136,82],
    [589,369,137,113],[773,208,149,98],[817,458,125,117],[985,332,112,102],
  ],[[64,320],[1082,530]]),
  makeMap('depot','Ash Depot',[93,66,57],[[350,582],[735,128]],[
    [173,158,159,95],[170,413,98,136],[385,82,129,137],[393,327,108,147],
    [562,248,204,67],[592,510,87,110],[812,393,144,99],[910,170,173,86],[1015,489,120,83],
  ],[[64,360],[1082,360]]),
];
export const arenaFor=id=>arenas.find(arena=>arena.id===id) || arenas[0];
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function clear(x, y, r = radius, arena=arenas[0]) {
  return x >= r && x <= width-r && y >= r && y <= height-r &&
    arena.walls.every(([a,b,w,h]) => x+r <= a || x-r >= a+w || y+r <= b || y-r >= b+h);
}

export function move(actor, dx, dy, arena) {
  if (clear(actor.x + dx, actor.y,radius,arena)) actor.x += dx;
  if (clear(actor.x, actor.y + dy,radius,arena)) actor.y += dy;
}

function castWalls(x,y,dx,dy,max,arena) {
  let limit = max, reflectX=false, reflectY=false;
  for (const [a,b,w,h] of arena.walls) {
    if ((!dx && (x < a || x > a+w)) || (!dy && (y < b || y > b+h))) continue;
    const tx = dx ? [(a-x)/dx, (a+w-x)/dx] : [-Infinity,Infinity];
    const ty = dy ? [(b-y)/dy, (b+h-y)/dy] : [-Infinity,Infinity];
    const enterX=Math.min(...tx), enterY=Math.min(...ty);
    const start=Math.max(enterX,enterY,0);
    if (start>limit || start>Math.min(Math.max(...tx),Math.max(...ty))) continue;
    if (start<limit) {reflectX=false;reflectY=false;}
    limit=start;
    reflectX ||= enterX>=enterY-1e-9;
    reflectY ||= enterY>=enterX-1e-9;
  }
  return {limit,reflectX,reflectY};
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
    const {limit,reflectX,reflectY}=castWalls(x,y,dx,dy,Math.min(remaining,edgeX,edgeY),arena);
    x+=dx*limit;
    y+=dy*limit;
    points.push({x,y});
    remaining-=limit;
    if (remaining<=epsilon) break;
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
  for (const [x,y,w,h] of arena.walls) {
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
      [i%columns ? i-1 : -1, i%columns<columns-1 ? i+1 : -1, i-columns,i+columns].filter(j=>open[j]) : []));
  }
  return navigation.get(arena);
}
function nearest(point,neighbors,arena,canConnect) {
  let best = Infinity, index = -1;
  for (let i=0;i<nodes.length;i++) {
    if (!neighbors[i].length) continue;
    const dx=point.x-nodes[i].x, dy=point.y-nodes[i].y;
    const d=dx*dx+dy*dy;
    if (d >= best || (canConnect && !canConnect(nodes[i])) || !visible(point,nodes[i],arena)) continue;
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
