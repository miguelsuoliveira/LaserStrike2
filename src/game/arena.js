export const mapScale=1.4;
export const width = 1680, height = 1008, radius = 13;
export const runSpeed = 175;
export const sides = ['Liberals', 'Counter Liberals'];
export const colors = ['#ffa465', '#6db6ff'];
const harborWalls = [
  [180,115,180,115], [180,490,180,115], [405,0,130,105], [405,615,130,105],
  [385,270,130,180], [600,165,105,115], [600,440,105,115], [557,326,90,68],
  [770,0,300,65], [770,655,300,65], [800,280,180,160], [1020,196,180,65],
  [1020,459,180,65], [740,115,47,52], [740,553,47,52],
];
const decorations={
  harbor:{kind:'tyres',cover:[[110,88,45,24],[102,408,52,29],[333,248,53,24],[320,471,52,26],[539,157,24,61],[692,350,55,28],[692,350,25,48],[552,574,32,28],[971,103,50,24],[991,595,54,24],[1120,327,26,52]]},
  glass:{kind:'glass',cover:[[111,120,24,57],[139,320,58,18],[328,376,25,62],[491,176,35,20],[590,17,55,23],[697,344,22,55],[864,281,61,23],[980,420,59,23],[894,612,22,58],[1126,548,19,66],[333,580,46,22]]},
  canal:{kind:'trees',cover:[[119,187,29,25],[114,384,32,31],[215,489,48,22],[350,209,22,54],[426,422,24,50],[588,242,58,22],[637,564,25,34],[713,420,29,25],[859,333,28,30],[923,179,25,33],[1095,650,32,23]]},
  observatory:{kind:'equipment',cover:[[123,211,45,23],[125,430,23,50],[279,305,65,21],[358,626,27,42],[485,405,23,60],[616,273,48,22],[732,497,38,25],[847,93,26,56],[1061,94,58,23],[934,605,27,36],[1095,435,35,25]]},
  depot:{kind:'scrap',cover:[[103,120,40,28],[97,503,34,32],[283,298,58,26],[315,661,69,21],[455,280,31,25],[541,415,73,28],[731,583,44,31],[786,227,29,49],[843,321,58,24],[977,322,26,54],[1128,310,21,50]]},
};
const routes={
  harbor:[[100,310],[252,355],[330,85],[562,137],[720,347],[559,593],[323,642],[922,631],[1095,359],[925,222]],
  glass:[[120,370],[316,280],[481,334],[690,303],[716,475],[938,467],[1060,464],[897,387],[747,90],[514,111]],
  canal:[[112,481],[207,223],[305,148],[421,226],[589,432],[717,515],[886,563],[977,379],[932,252],[634,192]],
  observatory:[[126,325],[260,464],[418,553],[643,596],[775,577],[980,538],[925,340],[980,144],[746,171],[487,180]],
  depot:[[119,356],[226,343],[331,492],[353,586],[530,487],[689,413],[797,331],[1075,355],[808,134],[600,130]],
};
const point=([x,y])=>[x*mapScale,y*mapScale];
const rectangle=box=>box.map(value=>value*mapScale);
function makeMap(id,name,palette,positions,structures,starts) {
  const {kind,cover}=decorations[id];
  const scenery=cover.map(rectangle);
  // Keep the main lanes clear and leave a full two-player gap around site cover.
  const siteCover=positions.flatMap(([x,y])=>[[x-56,y-28,28,14],[x+29,y+14,38,16]])
    .filter(([x,y,w,h])=>!structures.some(([sx,sy,sw,sh])=>
      x<sx+sw+38 && x+w>sx-38 && y<sy+sh+38 && y+h>sy-38))
    .map(rectangle);
  return {
    id,name,palette,kind,scenery,siteCover,
    walls:[...structures.map(rectangle),...siteCover],
    spawn:starts.map(point),
    sites:positions.map(([x,y],i)=>({x:x*mapScale,y:y*mapScale,name:i?'B':'A'})),
    patrol:routes[id].map(coords=>{const [x,y]=point(coords);return {x,y};}),
  };
}
export const arenas=[
  makeMap('harbor','Port Meridian',[89,71,54],[[894,147],[894,569]],harborWalls,[[64,360],[1082,360]]),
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
export const {sites,walls,spawn}=arenas[0];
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
    const enterX=dx ? ((dx>0 ? a : a+w)-x)/dx : -Infinity;
    const exitX=dx ? ((dx>0 ? a+w : a)-x)/dx : Infinity;
    const enterY=dy ? ((dy>0 ? b : b+h)-y)/dy : -Infinity;
    const exitY=dy ? ((dy>0 ? b+h : b)-y)/dy : Infinity;
    const start=Math.max(enterX,enterY,0);
    if (start>limit || start>Math.min(exitX,exitY)) continue;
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
