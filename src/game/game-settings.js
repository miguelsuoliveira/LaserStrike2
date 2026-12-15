import { arenas } from './arena.js';
import { graphicsPresets } from './arena-quality.js';
import { defaultRounds,roundOptions } from './match.js';

const storageKey=scope=>'laser-strike-settings-'+scope;

export function readSettings(scope) {
  try {return JSON.parse(localStorage.getItem(storageKey(scope))) || {};} catch {return {};}
}

export function saveSettings(scope,settings) {
  try {localStorage.setItem(storageKey(scope),JSON.stringify(settings));} catch {}
}

export function matchSettings(scope) {
  const saved=readSettings(scope);
  return {
    size:Number.isInteger(saved.size) && saved.size>=1 && saved.size<=10 ? saved.size : 5,
    rounds:roundOptions.includes(saved.rounds) ? saved.rounds : defaultRounds,
    level:['Relaxed','Standard','Expert'].includes(saved.level) ? saved.level : 'Standard',
    mapId:arenas.some(arena=>arena.id===saved.mapId) ? saved.mapId : 'harbor',
    graphics:Object.hasOwn(graphicsPresets,saved.graphics) ? saved.graphics : 'high',
    name:typeof saved.name==='string' ? saved.name.slice(0,24) : '',
    publicRoom:saved.publicRoom===true,
    requiresCode:saved.publicRoom!==true || saved.requiresCode!==false,
  };
}
