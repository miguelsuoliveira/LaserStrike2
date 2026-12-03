const actorFields=['x','y','hp','maxHp','powerUp','angle','name','team','slot','ammo','item','credits',
  'reload','hitFlash','bought','kills','deaths','assists','damage','look','beamFired','hitSlow','dashCooldown'];

export function packActors(actors) {
  return actors.map(actor=>actorFields.map(field=>actor[field]));
}

export function unpackActors(rows) {
  return rows.map(row=>{
    const actor={};
    for (let i=0;i<actorFields.length;i++) actor[actorFields[i]]=row[i];
    return actor;
  });
}
