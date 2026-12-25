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

## Start here next time (status 2026-12-25, evening)

**Where we are.** The first real fight exists. Roman pawn against Germanic pawn, both men made by Meshy from Daniel's drawings, everything else in code: spears, the pilum sticks in the shield, bends and breaks, the sword comes out, the spear is cut through, the knife, the kill, blood that stays on the slabs. Every run is mixed differently (openings, scratches, winner, way of falling). Open the page "Roman Chess: ein Kampf", or run `npm run dev` and open `/battle.html`.

**Decide this first:** does the fight convince Daniel on his iPad? Two questions: does it feel like a real fight, and what does the counter in the top left corner say after a few minutes (pictures per second, sharpness)?

**Known weak spots**

- When a Roman raises his arm far above the shoulder, the shoulder plates crumple. The fight avoids that pose.
- Hands and faces do not move by themselves: no open mouth, no blinking.
- The German has no fur cloak yet, and all men of one side share one face.
- Forest and meadow are simple.
- The fights are not connected to the chess rules yet.

**Next steps, in this order**

1. Collect Daniel's notes on the fight and fix those.
2. Only then: connect the fight to a real pawn capture in the game, with a way to skip it.
3. Then the next piece. Each new man needs one Meshy model (front picture is enough, `Meshy 6 Lite`, FBX or GLB); `tools/men/build.sh` turns it into a painted, movable soldier.

**How it is built.** `src/battle/`: `fight.ts` holds the scenes as plain data and is the place to add new moves, `fighter.ts` turns them into a posture with footwork, `man.ts` moves the bones, `gear.ts` builds weapons and shields, `blood.ts`, `stage.ts`, `ranks.ts`. `tools/men/` makes the soldiers from Meshy model plus drawing.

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

### Long-term dream

**A fight in stages.** A Roman and a German fight with spears. A spear breaks. The Roman draws his sword and the fight goes on. If the game can do this, it is worth it to Daniel.

### Suggestions from Claude, not decided

- **Build fights in stages from the start** (approach, spear, break or loss, sword, death), so the dream is added as one more stage instead of a rewrite. Mixing the stages also gives the variety.
- **The Roman spear is the pilum**, a heavy javelin. Legionaries mainly fought with the sword and threw the pilum first, but it could also be used to stab. A shank that bends or breaks fits it well.
- **Blood stays for the whole game**, a new game starts clean.
- **Path:** character sheets (`vision/sheet-…`) → 3D models with Meshy or Tripo → motion-capture moves → one full fight tested on the iPad → only then the other pieces.

### The pieces (status 2026-12-25)

| Piece | Rome | Germanic tribes | Sheet |
|---|---|---|---|
| Pawn | Legionary, pilum and sword | Warrior, spear and knife | done (01, 02) |
| Knight | Cavalryman | Rider on a shaggy horse | done (03, 04) |
| Bishop | Eagle bearer | Old priest in a wolf skin | done (05, 06) |
| Rook | Wooden siege tower on wheels | Rough copy from tree trunks | done (07, 08) |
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
