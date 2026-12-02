# Laser Strike 2

**Theme:** Fictional crews contest a relay in Port Meridian.

- ✅ **World** Original Mediterranean-inspired arena with two relay sites.
- ✅ **Player** Top-down 2D, WASD and mouse. Choose either crew.
- ✅ **Goal** Choose the round limit, default 11. Teams switch sides at the midpoint and even limits allow draws.
- ✅ **Mechanics** Activate or disable the relay, earn credits, buy pulse equipment, and switch roles at halftime.
- ✅ **Details** Main menu, HUD, minimap, scoreboard, pause and results.

## Game map
Supply desk → courtyards and relay sites → round rewards → next supply desk.

## Rounds
- [x] Built AK-Strike from the supplied brief.
- [x] Details 2: Equipment damage stats, hit feedback, and patrolling bots with slower turns and less accurate aim.
- [x] Details 3: Plant and defuse timers, range-aware bots, and damage per hit in the shop.
- [x] Details 4: First Blood flash and announcements for 2, 3, and 5 player eliminations in a round.
- [x] Details 5: Orange Liberals and blue Counter Liberals.
- [x] Details 6: Original synth music, gameplay sound cues, and bot names.
- [x] Details 7: Team-relative elimination messages and a damage-ranked winners’ stage.
- [x] Mechanics: Eliminated characters drop weapons. Players and bots can swap with drops.
- [x] Details 8: Original top-down tactical characters with team uniforms and walking poses.
- [x] Details 9: Dropped weapon labels show only within pickup range.
- [x] Details 10: Renamed the game to Laser Strike.
- [x] Details 11: Boosted music and sound effects.
- [x] Details 12: Low, Medium, and High graphics presets, with High as the default.
- [x] Details 13: Renamed the game to Laser Strike 2 and updated its description.
- [x] Details 14: Ring bell at the end of each buy phase.
- [x] Mechanics: Lasers pierce enemies until a wall or their maximum range.
- [x] Added a link to the separate LAN edition for players on different devices, with automatic LAN host discovery.
- [x] LAN team selection respects the host’s team size and fills empty slots with bots at match start.
- [x] LAN motion smoothing and faster active-match input updates.
- [x] LAN shared pause, player departure notices, and return to the main menu when the host leaves.
- [x] LAN rooms show and enforce the current total player limit.
- [x] Shared ready flow, round steppers, in-match audio controls, and LAN hit feedback.
- [x] Ten-second shop, character customization, online reconnect, and shooter-side hit timing.

- [x] Online shots resolve between world ticks, with immediate confirmation for ready shots.
- [x] Five-second plant and defuse actions lock movement and shooting, with contextual phone interaction labels.
- [x] Refined contrast, surface detail, and laser lighting across the three graphics presets.
- [x] An uncovered defusing bot breaks off to fight the attacker when hit.
- [x] Lasers bounce off arena walls and can still pierce several targets per shot.
- [x] Bots use bank shots and desktop match margins pick up blurred colors from the arena edges.
- [x] Character looks persist across visits and share a browser profile, with a code for separate site addresses.
- [x] The player ring turns orange while carrying the relay and white after planting.
- [x] Added six character patterns and kept older saved character codes compatible.
- [x] Bots match player speed, search around cover after losing sight, and use obstacle corners for firing and reloading.
- [x] Main menus in every mode show Music and Sound Effects toggles.
- [x] A planting bot cancels and fights back when hit, then starts planting again once clear.
- [x] Bots spread out around teammates, sidestep during fights, and still follow cover routes.
- [x] Bots patrol around a planted relay, assign one defuser, and hunt a lone player who stays away from the objective.
- [x] Bomb-site patrols keep a wider ring and avoid cutting through the bomb.
- [x] Guards patrol roughly half a map away and route around the bomb site and obstacles.
- [x] One bot handles a dropped or planted relay while nearby guards move out and patrol for opponents.
- [x] Reloading appears below the crosshair, and hit characters briefly flash red.
- [x] The hosted main menu has separate Play LAN Server and Play Online buttons.
- [x] Tapping a touchscreen desktop reveals touch controls while keeping the desktop layout.
- [x] The local main menu starts LAN on demand and groups LAN beside Online on the hosted menu.
- [x] Touch joysticks scale with display size, up to triple size on desktop.
- [x] Phone camera shows more of the arena and zooms farther out on larger mobile displays.
- [x] The local player briefly flashes white when each round begins.
- [x] First-shop power-ups boost damage, speed or health, shopping waits for Start, and the desktop camera follows with a light zoom.
- [x] Added the short-range shotgun, longer player flash, scalable desktop HUD, and a nearby planted-bomb arrow.
- [x] Added a continuous Laser that deals damage every tenth of a second and self-recharges when idle.
- [x] Desktop matches use a closer camera that starts panning earlier as the player moves.
- [x] Clear arena edges reveal streets, food stalls, and trees behind a barricade.
- [x] Random fallback power-ups, HUD boost display, scouting and bot-only team sightings, and a larger shadowed district outside the arena.
- [x] Longer Shotgun range, distinct pellet streaks, and bots sidestep crowded paths.
- [x] Speed also boosts reload and recharge, and Health increases magazine capacity by 50% rounded up.
- [x] Both teams’ shotgun pellets render as short electric sparks.
- [x] Audio starts when permitted, falls silent when unfocused, and switching tabs pauses the match.
- [x] Each gun has its own laser-tag shot color and shape.
- [x] Power-up descriptions are visible, and Destroyer boosts fire rate by 50%.
- [x] Tanker gains weapon range, and Speedster plants and defuses faster.
- [x] Tanker and Speedster use larger and smaller character silhouettes and matching collision sizes.
- [x] Laser bots track targets by smoothly sweeping the continuous beam.
- [x] Smaller online updates, steadier motion through jitter, and cached arena barricades.
- [x] Power-ups keep a 1.5× primary boost and use 1.25× secondary boosts.
- [x] All power-ups share the standard character size and hitbox.
- [x] Menus, previews, scoreboard, and touch panels use short UI animations with reduced-motion support.
- [x] Each gun has its own held and dropped weapon sprite, with a more dramatic synth soundtrack.
- [x] Lower-key music fades over three seconds at planting, pings ramp up, and held guns have shaded depth.
- [x] Five map soundtracks, darker weapons with glowing accents, and a per-weapon bot cap.
- [x] The original soundtrack plays in menus and room lobbies, with map tracks during matches.
- [x] Bots may share weapons and only buy upgrades within their own budget.
- [x] Bots shop independently based on damage, fire rate, close-range, or long-range preferences.
- [x] Weapons have reload handling, Laser charge feedback, and arm-and-gun recoil animations.
