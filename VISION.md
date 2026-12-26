# Roman Chess: vision

_Captured 2026-10-10 from Daniel's voice note. An earlier attempt was an empty Godot project (RomanChess2D, June 2025); the idea keeps coming back._

## Daniel's picture (his words, lightly condensed)

- (Superseded 2026-10-28, see update below.) As a child he imagined a pawn not as one soldier but as a whole **unit**: a tight, ordered rectangle of Roman soldiers. He loves the **order of the Roman army** and its hierarchy of unit sizes, which he met while learning Latin (contubernium → centuria → cohors → legio).
- **Animated battles** make chess attractive. Inspiration: Harry Potter's wizard chess (the queen walks over, lifts her chair and smashes the other piece) and *Battle vs Chess*. Animations can start simple and grow more elaborate.
- **White = Romans.** Black is open: Germanic tribes, Greeks or monsters. More skins later.
- **3D, possibly with a fixed camera** to keep it simple. An app he would buy himself.
- A side project: Daniel mostly talks to a model, the model builds.

## Update 2026-10-28 (Daniel): the pawn

- **A pawn is one Roman legionary**, not a whole unit: a soldier with a large curved, semi-cylindrical shield (scutum) and a spear/pilum.
- The pawn row then forms a **shield wall**: a line of big curved shields side by side. That is the image Daniel wants.
- The "pawn = whole legion" idea stays in the background only, maybe as a later skin or mode.
- Target devices: iPhone and iPad first (Daniel has an iPhone 14), later everything. Daniel has no Mac, only Ubuntu 22.04, so browser first; App Store later via a cloud Mac build.

## Start here next time (status 2026-12-26, morning)

**Where we are.** The whole chess game is a battle now (pictures: `vision/battle-2026-12-26.jpg`). Page "Roman Chess: die Schlacht", or `npm run dev` and open `/schlacht.html`. You play Rome, the computer plays the Germanic tribes, same rules and same opponent as in the live game. The live game on `main` is untouched.

**What Daniel asked for in the night of 2026-12-26, and what happened to it**

| His words | Now |
|---|---|
| "Too timid and too slow. As soon as you hit attack, they just get right to it." | The attacker throws, runs or jumps at once. No circling, no stepping back. Everything runs about a fifth faster. |
| "More sword fights, click cluck, exchanges. Maybe you hurt him, but you don't kill him." | Blade meets blade in series of blows: high, right, left, low, thrust. Wounded men stagger, bleed and fight on. Spears are usually gone after a few seconds. |
| Spin with the sword, clockwise, deep into the body | `whirl`. The other man can also duck under it (`duck`). |
| He kneels, the cut goes through the collarbone, sword pulled out with effort, then the last blow | `collarbone`. Sometimes he still parries the first one. |
| Beat him to death with the edge of the shield | `rim` |
| Jump, sword or lance from above; can miss, then it is over quickly for him | `leap`, `missedLeap` |
| Very close, left hand on his shoulder, through the belly, head to head, down to the ground together | `embrace` |
| Archer: arrows in the shield, one after another; or he gets through and kills the archer | **Archers stand on the towers.** `volley`, `storm`, `shotdown`, `firearrows` |
| Spears stay in the shield, he cuts them off, the stumps stay for good | Done, also for arrows (`scars.ts`) |
| Horses: lance at full speed, he flies three metres back. And the other way round | `lance`, `trample`, `joust`; `brace` (spear planted in the ground), `dismount` |
| Bishops: lightning or magic, more religious | `lightning`: the legion eagle carries Jupiter's bolt, the priest calls Donar. `ravens`: the birds he reads omens from attack. |
| Towers: go wild | They shoot, roll over people, burn (`arson`, `torch`, `firearrows`) and break into planks |
| Pick up a second sword, loot shields and lances, two-sword style | The winner may take a second blade, the enemy's shield or his spear and keeps it. Two blades have their own blows and three endings (`twinCross`, `twinWhirl`, `twinThrow`). |
| "The Germans had axes, right?" | Yes, see below. Two in five warriors carry one. The others have a single-edged sword instead of the short knife from the drawing. |
| Symbols are oldish, especially the queen | New flat ones, drawn from scratch (`signs.ts`) |
| Step sound and metal clang are not good | Parked: one line in `sound.ts` (`PARKED`) |
| More creative surroundings | Roman marching camp behind your army, a sacred grove with altar, pole gods and looted shields behind theirs, fires, flags, ravens |

**Added by Claude, not asked for:** at checkmate the beaten king throws down his sword and kneels while the other army cheers; a red ring under a king in check; lightning when a pawn becomes a queen; tunics in different wool colours so the warriors do not look like copies; the cloaks from the drawings (purple, fur, red, green), they swing; a war cry at the start and cheering after a win.

**"Let them fight 1,000 battles, keep the best."** (Daniel's idea from 2026-12-25.) Planning a fight takes a quarter of a millisecond. So before every duel the game plans about a dozen, rates them (variety, wounds on both sides, nobody slides or stands inside the other) and shows the best one. `src/battle/director.ts`.

**Why archers on the towers (Claude's decision, easy to change).** The Rodin credits are used up, so there were no new bodies. The two riders' bodies fit the archer drawings well (mail shirt, green tunic), bow and quiver are built in code. A rook strikes along straight lines from far away, just like an archer. The chess set stays as it is.

**Parked by Daniel (2026-12-26):** dismemberment as a long-term idea; a setting for how much violence is shown. First the features.

**What is not right yet**

- Not tested on a real phone. More is drawn now than on 25 December (about 290 draw calls and 640,000 triangles at the start of a game). If it stutters, the sharpness goes down by itself; after that the grove and the camp would go first.
- Riders, towers and priests have two or three scenes each, not dozens. After a few games you will have seen them.
- Open mouths and different faces are still missing: all legionaries share one face, all warriors too.
- Close up, a cloak sometimes lets armour or hair poke through.

**Next step:** Daniel plays and says what bothers him first.

**How to add an idea.** A new ending for a duel is one entry in `src/battle/ends.ts`: when it fits, how often, what happens. A new scene for riders, towers or priests is one entry in `scenes.ts`. A new blow is a few numbers in `book.ts`. Nothing else has to change.

**How it is built.** `src/battle/`: `fight.ts` plans a duel (opening, series of blows, ending), `fighter.ts` turns the plan into posture and footwork, `man.ts` moves the bones, `actor.ts` is one man in a scene, `archer.ts`, `mount.ts`, `tower.ts`, `soldier.ts` are the figures on the board, `gear.ts` builds weapons and shields, `fx.ts` fire, smoke and lightning, `camp.ts` and `ravens.ts` the surroundings, `cape.ts` the cloaks, `director.ts` picks the best fight, `blood.ts`, `stage.ts`, `sound.ts`. `game.ts` runs the chess game, `field.ts` knows who stands where, `cast.ts` says who plays which piece and what he carries. `tools/men/build.sh` makes the light figures from the Rodin models in `figures/`.

### What we know about the real ones (2026-12-26)

- **Axes, spears and clubs** lay with the dead of Alken Enge in Jutland, a battle of the early 1st century, the time of Germanicus ([report](https://www.bangordailynews.com/2013/04/04/news/remains-of-40-soldiers-from-time-of-christ-excavated/), [study](https://pmc.ncbi.nlm.nih.gov/articles/PMC6003345)). The famous throwing axe, the francisca, is centuries later.
- **The spear was the main weapon**, swords were rarer. Our many sword fights are a wish for the film, not history.
- **Throwing away the shield was the worst disgrace** for a Germanic warrior (Tacitus, Germania 6). In the game Romans therefore do it more often than Germans.
- **Priests** read the flight of birds and the snorting of white horses, and carried signs from the groves into battle (Germania 7 and 10). Hence the ravens. Lightning is of course invention, but both sides had a thunder god.
- **Altars in the groves and skulls on the trees**: that is what Germanicus' men found in the Teutoburg Forest (Tacitus, Annals I 61). Hence the grove. Legion XXI on the flags marched with him.

### Earlier feedback that still counts

- **The whole field stays in view** (2026-12-25), like the wizard chess in Harry Potter. Coming closer is only a setting. The winner walks onto the square he won.
- On his computer the board is easy to read and stays smooth.
- Weapons must not tremble. `tools/check/jitter.cjs` measures it.

## Update 2026-12-25 (Daniel): real battle

What Daniel decided or asked for. Where it differs from the older sections, this one counts.

- **A real battle.** Living soldiers who fight and kill each other, brutal because it is believable (roughly PG-13 to 18). The players are the commanders. It should feel like it is about something.
- **One man per piece.**
- **Blood is random and stays** on the battleground.
- **Variety.** No fight should look like the last one; ideally each is unique.
- **Romans stand in a row with big shields in front and spears.** Shields never on the back.
- **Art style:** panel B in `vision/style-four-panels-B-chosen.jpg`: realistic people, softly brushed surfaces.
- **Light:** normal and well lit, like that panel B. No harsh sun, no long shadows, not too dark.
- **Has to run in real time on phone and iPad.**
- **Two versions:** the marble and oak statue version is kept on the branch `battle-test`; the real battle is the main one. The Han dynasty is parked (`parked-han-pawn`).

### Parked ideas for the fights (Daniel, 2026-12-25)

Not now. First the other figures and the game.

1. (Done differently, 2026-12-26, see above.) **Let them fight 1,000 battles, keep the 100 best.** Put the men into a simulation, let them fight about 1,000 battles, pick the most interesting ones and play those in the game.
2. **Moves that go wrong.** One man tries to slam the other with his shield, misses and loses his balance. In one version he saves himself with the shield, in another the opponent uses it and kills him.
3. **Research how they really fought.** History books, videos, people who have tried it. Players who look closely should notice that somebody thought deeply about every detail, down to how a man holds and uses his weapon.
4. (Done 2026-12-26.) **A soldier has a history.** What happens to him stays with him: a broken spear, wounds, a lost shield. After a win he might take his opponent's weapon, perhaps rarely. What does history say about that? Careful: he must never run out of weapons, so perhaps he always keeps a sword.

Notes from Claude, not decided:

- On 1: a fight is only a number (the seed) plus the winner, so 1,000 good ones cost no more space than 100. With about 20 captures per game, 100 fights would all be seen after five games. The hard part is telling a computer what "interesting" means; Daniel's own ratings would be the best start. Today a fight is planned in advance from chance and state. Men who truly react to each other would be a bigger rebuild.
- On 2: this also helps against "too choreographed", because mistakes surprise. It fits into the fight book as further answers.
- On 3: do this before adding many more moves, otherwise we polish things that were wrong. Every move in the book should then name its source.
- On 4: only the look may change, never who wins, otherwise it is no longer chess. A pawn without shield or spear must still be recognisable as a pawn from above. Taking back a move has to bring back the soldier's earlier state as well.

### Long-term dream

**A fight in stages.** A Roman and a German fight with spears. A spear breaks. The Roman draws his sword and the fight goes on. If the game can do this, it is worth it to Daniel.

### Suggestions from Claude, not decided

- **Build fights in stages from the start** (approach, spear, break or loss, sword, death), so the dream is added as one more stage instead of a rewrite. Mixing the stages also gives the variety.
- **The Roman spear is the pilum**, a heavy javelin. Legionaries mainly fought with the sword and threw the pilum first, but it could also be used to stab. A shank that bends or breaks fits it well.
- **Blood stays for the whole game**, a new game starts clean.
- **Path:** character sheets (`vision/sheet-…`) → 3D models with Rodin → motion-capture moves → one full fight tested on the iPad → only then the other pieces.

### The pieces (status 2026-12-26)

| Piece | Rome | Germanic tribes | Sheet |
|---|---|---|---|
| Pawn | Legionary, pilum and sword | Warrior, spear and sword or axe | done (01, 02) |
| Knight | Cavalryman | Rider on a shaggy horse | done (03, 04) |
| Bishop | Eagle bearer | Old priest in a wolf skin | done (05, 06) |
| Rook | Wooden siege tower on wheels, archer on top | Rough copy from tree trunks, archer on top | done (07, 08) |
| Queen | Agrippina | Thusnelda | done (09, 10) |
| King | Germanicus | Arminius | done (11, 12) |

Rooks are moving buildings (Daniel's idea). Wood instead of stone and the two couples as king and queen are Claude's suggestions.

### Idea: choose your army (Daniel)

Before a game, a beautifully designed menu asks the player which figure should play which piece: "I want this one as my bishop." Figures that did not make it into the standard set live on as choices.

- **Bolt thrower** (`vision/alt-roman-bolt-thrower.jpg`): Daniel wants to keep it, for example as a bishop, because a bishop also strikes along long lines.
- **Archers** (`vision/alt-roman-archer-syrian.jpg`, `vision/alt-germanic-archer-hunter.jpg`): also good bishops. The Syrian's look is known mainly from about 100 years later.
- **Aurochs bull** (`vision/alt-germanic-aurochs-bull.jpg`): was planned as the Germanic rook. Daniel was not convinced, so it is only a possible alternative.

Suggestions from Claude, not decided: at most two figures per piece at first, since each one needs its own model and fights. Every piece type needs a fixed sign (for example on the ground beneath it), so that the opponent always sees what is a bishop. One full standard set comes first, then the menu.

## Open questions

- Who is Black?
- Fixed or free camera?
- Platform: browser first (playable on phone), or Godot?

## Notes from Claude (2026-10-10, suggestions, not decisions)

- **Black:** Germanic tribes fit best. Historically (Teutoburg, AD 9) and visually: tight Roman blocks against loose, wild clusters makes the theme "order vs. chaos" visible on the board. Monsters would break the tone.
- **Platform:** a browser game (three.js, fixed camera) is the shortest path from talking to playing, and it runs on the phone. Godot can come later if it ever needs to be a store app.
- **Hard part:** code and rules are easy for today's models. Art and character animation are not. Start with stylized low-poly figures built in code or free CC0 asset packs, and keep Harry-Potter-level animation as a later stage.
