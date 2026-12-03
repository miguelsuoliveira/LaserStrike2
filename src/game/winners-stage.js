import { sides } from './arena.js';
import { actorLook,characterFigure } from './character-look.js';

const ordinal = rank => rank+(['st','nd','rd'][rank-1] || 'th');

export function winnersStage(team, roster) {
  const columns=Math.min(5,roster.length);
  const layout=roster.length>5 ? 'wide' : roster.length>3 ? 'medium' : 'close';
  return `<section class="winners-stage ${layout} ${team?'b':'a'}" aria-label="${sides[team]} ranked by damage">
    <div class="stage-lights" aria-hidden="true"></div>
    <ol class="stage-lineup" style="--columns:${columns}">${roster.map((actor,index)=>`
      <li class="stage-place" data-rank="${index+1}">
        ${characterFigure(team,actorLook(actor))}
        <div class="stage-plinth">
          <strong class="stage-rank">${ordinal(index+1)}</strong>
          <strong class="stage-name">${actor.name}</strong>
          <span class="stage-damage">${actor.damage.toLocaleString()} DMG</span>
        </div>
      </li>`).join('')}</ol>
  </section>`;
}
