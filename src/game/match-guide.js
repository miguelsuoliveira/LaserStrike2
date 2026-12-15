import { sides } from './arena.js';
import { dashCooldown } from './match.js';

function objective(team,attack,mobile) {
  const planting=team===attack;
  const action=planting ? 'Plant' : 'Defuse';
  const input=mobile ? `Hold ${action}` : 'Hold E';
  const description=planting
    ? `Carry the bomb to site A or B. ${input} to plant it, then guard it until it goes off.`
    : `Stop the other team from planting. If they plant, reach the site and ${input.toLowerCase()} to defuse before it goes off.`;
  const screenshot=planting ? 'planting' : 'defusing';
  return {
    title:`${action} the bomb`,
    description,
    image:`<img class="guide-screenshot" src="/assets/images/relay-${screenshot}.jpg" width="720" height="360"
      alt="Player ${screenshot} the bomb at site A. The action timer shows 2.6 seconds left.">`,
  };
}

export function isSideSwitchGuide(match) {
  return match?.phase==='halftime' ||
    (match?.phase==='buy' && match.round===Math.floor(match.roundLimit/2)+1 && match.round>1);
}

export function sideSwitchGuide(match,{mobile}) {
  const switching=match.phase==='halftime';
  const {title,description,image}=objective(match.player.team,switching ? 1-match.attack : match.attack,mobile);
  return {title:`Now you ${title.toLowerCase()}`,body:`<div class="match-guide">
    <p>${description}</p>${image}
    <div class="actions side-switch-actions">
      <button type="button" class="primary" data-action="switch-continue" ${switching?'disabled':''}>Continue</button>
    </div>
  </div>`};
}

const keyboard=[
  ['Move','Use W, A, S, and D to move.',['W','A','S','D']],
  ['Aim and shoot','Aim with the mouse and left-click to fire.',['Mouse','Left click']],
  ['Interact','Press E to pick up a nearby weapon. Hold E to plant or defuse.',['E']],
  ['Reload','Press R to reload. The Laser recharges on its own.',['R']],
  ['Dash',`Press Space while moving to dash in that direction. The default cooldown is ${dashCooldown} seconds.`,['Space']],
  ['Scoreboard','Hold Tab to see the scoreboard.',['Tab']],
  ['Pause','Press Esc to pause or resume the match.',['Esc']],
  ['Spectate','After you die, left-click for the next teammate or right-click for the previous one.',['Left click','Right click']],
];

function phoneDiagram(highlight,tap) {
  const control=(name,label)=>`<span class="guide-phone-${name}${highlight===name?' guide-highlight':''}">${label}</span>`;
  return `<div class="guide-phone" aria-hidden="true">
    ${control('menu','Menu')}${control('use','Use')}${control('reload','Reload')}${control('dash','Dash')}
    ${control('move','Move')}${control(tap?'tap':'aim',tap?'Tap':'Aim + fire')}
  </div>`;
}

export function matchGuide(team,attack,step,{mobile,tap}) {
  const phoneControls=[
    ['Move','Drag the left joystick to move.','move'],
    ['Aim and shoot',tap?'Tap the arena in the direction you want to fire.':'Drag the right joystick to aim and fire.',tap?'tap':'aim'],
    ['Interact','Tap Use to pick up a nearby weapon. Hold Plant or Defuse at the bomb site.','use'],
    ['Reload','Tap Reload to reload. The Laser recharges on its own.','reload'],
    ['Dash',`Hold the movement joystick in a direction and tap Dash. The default cooldown is ${dashCooldown} seconds.`,'dash'],
    ['Match menu','Tap Menu for the scoreboard, pause, fullscreen, and audio controls.','menu'],
    ['Spectate','After you die, use the controls at the top left to switch views. If your team is eliminated, you can watch surviving enemies.'],
  ];
  const role=objective(team,attack,mobile);
  const instructions=[
    [role.title,role.description],
    [`Eliminate the ${sides[1-team]}`,`Take out every member of the ${sides[1-team]}. If the bomb is already planted, play the bomb objective too. Your team switches roles midway through the match.`],
    ...(mobile ? phoneControls : keyboard),
    ['Ready for equipment','Choose a power-up in the buy menu, then press Start.'],
  ];
  const [title,description,control]=instructions[step];
  const diagram=control ? mobile ? phoneDiagram(control,tap) :
    `<div class="guide-keys" aria-hidden="true">${control.map(key=>`<kbd>${key}</kbd>`).join('')}</div>` : '';
  const skip='<button type="button" class="guide-skip" data-action="guide-skip">Skip</button>';
  return {title,skip,body:`<div class="match-guide">
    <p>${description}</p>${step===0?role.image:diagram}
    <div class="actions"><button type="button" data-action="guide-back" ${step===0?'disabled':''}>Back</button>
      <span class="guide-progress">${step+1} / ${instructions.length}</span>
      <button type="button" class="primary" data-action="${step+1===instructions.length?'guide-end':'guide-next'}">${step+1===instructions.length?'End':'Next'}</button>
    </div>
  </div>`};
}
