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

## Start here next time (status 2026-12-25, night)

**Where we are.** Both armies are complete and alive in the real chess game (picture: `vision/board-new-armies.jpg`). You play Rome, the computer plays the Germanic tribes, same rules and same opponent as in the live game. **Whenever somebody on foot captures somebody on foot, they really fight**, kings and queens included. Knights ride through while the others step aside, and strike from the saddle. Towers roll on turning wheels, ram, and collapse. In castling the king walks around the rolling tower. From above every figure carries its chess symbol, so nothing gets mixed up on a phone. Fights can be skipped, made longer or switched off. Blood stays until a new game starts. Page "Roman Chess: die Schlacht", or `npm run dev` and open `/schlacht.html`. The live game on `main` is untouched.

**Daniel's answers (2026-12-25, 21:26, on his computer):** the board is easy to read, it stays smooth, and he enjoys watching the fights. So the short fights stay the default. Not tested yet: a whole game on the phone (frame rate under "Mehr", heat).

**The whole field stays in view (Daniel, 2026-12-25, 21:42).** His childhood picture is the wizard chess in Harry Potter: you see the whole battlefield, and two of them simply start to fight. So the camera does not zoom in by itself any more. The close view is still there as a setting ("Mehr" → "Nah heran"). The fight may leave the two squares, but in the end **the winner walks onto the square he won**. Neighbours step aside and go back afterwards. A man keeps what he has left: whoever lost his spear or shield stands there with his sword and fights his next fight that way.

**All figures exist in 3D now (2026-12-25, 23:10), made with Rodin instead of Meshy.** Daniel paid one month of Hyper3D Rodin (0.97 euros) and connected it to Claude. Twelve figures came out right at the first try: legionary, Germanic warrior, eagle bearer, priest, both queens, both kings, two riders, two horses. Plus both siege towers, the legion eagle, the raven staff and a gladius. Everybody has a skeleton down to the finger joints, the horses also have ten motions (stand, walk, trot, gallop, rear, kick front and back, hit, fall, stop). Group photo: `vision/figures-3d.jpg`. The models: `figures/*.glb`, shrunk from 60 to 5 MB each with no visible difference. The new pawns are clearly better than the Meshy ones and replace them. The Rodin credits are used up, nothing more is needed, the subscription gets cancelled.

**What is still missing on the figures (honest list):** capes for kings and queens, the drawings have them; all legionaries share one face, same for the warriors; pupils are vague up close; the priest's left sleeve is rough where it had to be cut from the robe; riders and towers only have short blows, no long fight of their own yet; the Germanic tower has no ladder.

**Bug he found:** weapons shook back and forth, as if they kept colliding. It was not the collision. The arm had two equally good solutions and jumped between them in every frame, in 58 of 60 fights, by up to 30 cm. Contact sheets of single pictures never showed it. Fixed, see DECISIONS.md.

**The fights themselves.** The fights are free. Each man picks his action from a fight book, the other one picks his answer. Distance, weapon, shield, tiredness and wounds decide what is likely. In 120 simulated fights there were 115 different ones. Only the winner is fixed, because in chess whoever captures wins. Open the page "Roman Chess: ein Kampf", or run `npm run dev` and open `/battle.html`.

**Daniel's feedback on the first fight, and what happened to it**

- "More creative, every fight new." Done: the fight book.
- "He throws the spear, the other one parries, he runs at him and stabs. Or the spear just hits, and that's it." Done, both.
- "A pawn can die a normal death by spear." Done: about 40 % of the fights are short.
- Hands and wrists looked wrong. Every finger moves on its own now, the wrist has natural limits.
- Arms went through shields. The shield gives way to the man's own arm, weapon and knee now.
- The tap that broke the spear was not believable. Now it takes a full blow with the middle of the blade, or a stamp with the foot.
- Meshes look low quality in places. Done: new bodies from Rodin.
- Faces are always serious. Open, can wait.
- Board and surroundings are simple. Open, comes after the men.

**Daniel's verdict on the free fights (evening of 2026-12-25):** "Already really good, as an upgrade to normal chess." Polishing the fights is parked now. The main thing comes first: the other figures and the game itself.

What he still noticed:

- The loser sometimes shows his neck too readily. Open.
- The thrown spear is his favourite, but it kills too easily. The other man could have dodged or defended himself. Open.
- The winner held his knife in an awkward way. Fixed.

**Next step:** Daniel plays a game and says what stands out. Claude's proposal after that: capes, different faces among the pawns, then the surroundings (forest, light), then real fights for riders.

**Ideas for the fight book** (add one line each, Claude builds them): `src/battle/book.ts` holds postures and attacks as numbers, `fight.ts` the special scenes.

- In: spear thrusts high, middle, low, from below and over the shoulder; throw; charge; shield bash; kick; sword thrust, stab over the rim, cut, backhand, cut at the leg; feint; circling. Answers: block, push aside, step back, sidestep, parry, get scratched, pilum breaks in the shield, spear chopped through, spear stamped to pieces, shield thrown away.
- Endings: spear over the rim, spear in the belly, thrown spear, charge, sword in the belly, hook the shield and stab, two cuts, forced to the knees.
- Not in yet: a shield slam that fails and throws the man off balance, dodging or catching a spear at the last moment, protecting the neck, wrestling, fighting on the ground, a man who runs away, helmet knocked off, two against one.

**Known weak spots**

- When a Roman raises his arm far above the shoulder, the shoulder plates stretch a little.
- No open mouth, no blinking. No capes yet. All men of one side share one face.

**How it is built.** `src/battle/`: `book.ts` and `fight.ts` decide and choreograph, `fighter.ts` turns that into a posture with footwork, `man.ts` moves the bones, `gear.ts` builds weapons and shields, plus `blood.ts` and `stage.ts`. `game.ts` runs the chess game, `field.ts` knows who stands where, `cast.ts` says who plays which piece and what he carries, `soldier.ts` is a person on foot, `mount.ts` a rider with his horse, `tower.ts` a siege tower, `theater.ts` holds what the game and the single-fight page (`/battle.html`) share. `tools/men/build.sh` makes the light figures from the Rodin models in `figures/`.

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

1. **Let them fight 1,000 battles, keep the 100 best.** Put the men into a simulation, let them fight about 1,000 battles, pick the most interesting ones and play those in the game.
2. **Moves that go wrong.** One man tries to slam the other with his shield, misses and loses his balance. In one version he saves himself with the shield, in another the opponent uses it and kills him.
3. **Research how they really fought.** History books, videos, people who have tried it. Players who look closely should notice that somebody thought deeply about every detail, down to how a man holds and uses his weapon.
4. **A soldier has a history.** What happens to him stays with him: a broken spear, wounds, a lost shield. After a win he might take his opponent's weapon, perhaps rarely. What does history say about that? Careful: he must never run out of weapons, so perhaps he always keeps a sword.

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
