# Cave Gunner: atmosphere and art direction
This document is the reference for everything the player sees or reads. If a change breaks a rule here, change the asset or update this document in the same commit.

## 1. Premise
The cave is a grave with no floor. Many peoples buried their dead, their gods and their judges in it, and none of them stayed asleep. The wanderer enters with nothing: no weapon, no name, one small light that follows them.

The feeling to protect is **quiet dread with small warmth**. The dark is large, old and patient. Each light is close, fragile and worth walking to.

The cave is unforgiving and fair. It kills quickly, it always warns first, and what the player earns at a campfire is never lost.

Under the oldest graves lies one more: a city that went down with its lights on. Its signs still burn, and its workers still keep their hours.

Three checks for any new asset:
1. Is most of the screen still dark?
2. Does one light source explain what is visible?
3. Does it look old, buried or worshipped? Machines exist only in the Neon Ossuary, and there they are as dead as everything else: broken, rusted and still running for nobody.

## 2. Visual pillars
- **Silhouette first.** A creature or plant must be recognisable as a flat black shape. Detail comes after that.
- **Dark mass, lit edge.** Bodies are near-black blue. A thin, cool rim light on the top left separates them from the background.
- **One accent per thing.** Each creature, plant or region owns one glowing colour. Everything else on it is dark or bone.
- **Drawn, then painted.** Everything looks like ink and gouache on paper: a dark outline that gets thick, thin and lost, a few flat tones with brushed borders, and one clear shadow shape. No smooth gradient, soft bevel, film grain, pixel edge, needle tip or cut-off base.
- **Quiet middle, rich edge.** Detail sits where shapes meet: the rim of the rock, the tips of plants, faces and hands. Large areas stay almost flat, so the eye can rest and find what matters.

### What we learn from other games
| Game | What we take |
|---|---|
| Hollow Knight, Silksong | Inked silhouettes, one hue per region, black mass around a lit path, curled tips |
| Ori, Will of the Wisps | Light that is painted into the picture. Light that a script adds to a surface looks like plastic |
| Cuphead | The ink line, and shapes that wobble on every second frame |
| Rayman Legends | Large, readable shapes with a crisp lit side and a shadow side |
| Gris | Flat washes, lines that get lost, and empty space |
| Owlboy | Warm and cool colours in the same picture |

### The ground is a drawing, not a texture
- Never light a noise field as if it had height. That gives the look of a 3D game, and was the main fault of the first version.
- A surface has at most three tones that hardly differ. Lines on it are drawn in some places and lost in others.
- Single stones stand at the rim of the rock and disappear toward the middle.
- Small one-off drawings (`litter`) lie on open floor: pebbles, a crack, bones, leaves, an old ring of signs. They are placed at random, so the repeat of the ground does not show.
- **Light has meaning.** Glow marks life, danger or reward. Do not use it as plain decoration.

## 3. Colour roles
Creature and reward colours are defined in `src/palette.ts`, and region colours in `src/world/biome.ts`. Do not write a new accent value inside a painter.

| Role | Colour | Rule |
|---|---|---|
| Void | `#05070d` | Eye sockets, deepest shadow. Pure black is not used. |
| Flesh and shroud | `#4a566e` to `#080b14` | Every monster body. |
| Bone | `#f1ead8` to `#5d5552` | Faces, skulls, masks, horns. Every monster shows bone. |
| Scarf red | `#f2674f` to `#7d2140` | The wanderer only. No monster or plant wears red. |
| Friendly light | `#7dffd8` | The wisp and the wanderer's own light. |
| Fire | `#ff9a4a` | Campfires, lit windows and life. It means safety. |
| Blaze | `#ff5a2a` | Ground that burns. It is redder than a campfire, has no ring of stones, and hurts. |
| Breath | `#fff0c8` | Last breaths and the remnant left at death. It means reward. |
| Trap light | `#f6ff5c` | Everything that was built to kill: plates, stone mouths, teeth, watchers. Nothing alive has this colour. |
| Storm | `#b8d2ff` | Lightning, and water that is about to carry it. |
| Obol gold | `#ffcf6a` | Only the two coins on the eyes of the Obol Widow. |
| Wanderer's fire | `#ffe2a0` | The wanderer's eyes, bullets and muzzle flash. |

### Regions
| Region | Mood | Accent | Ground | On the rock | Signature | Weather |
|---|---|---|---|---|---|---|
| Verdant Hollow | Damp, overgrown, watching | `#7dffd8` | Turf | Moss | Mushroom | Drizzle |
| Violet Deep | Cold, holy, sleepless | `#b48cff` | Veined marble | Glowing veins | Crystal | Still air |
| Ember Reach | Burned, dry, judged | `#ffb060` | Char with live cracks | Soot and cinders | Lantern flower, blaze | Ash and embers |
| Pale Barrow | Silent, white, hunted | `#d4eaff` | Snow | Drifts | Frosted shrub | Snow |
| Drowned Parish | Rotten, flooded, guilty | `#b8c48a` | Silt | Slime | Reeds | Storm |
| Neon Ossuary | Crowded, humming, abandoned | `#ff5ad2` | Deck plates with live tracks | Cables and small lamps | Neon sign | Violet rain |

Regions blend into each other. Keep rock and floor sheets neutral, and let the region tint them.

- Each region has its own ground cover and its own rock cap (`tools/art/covers.ts`). They are separate layers over the shared rock, and fade where regions meet. Never paint a region into the shared rock or floor.
- Covers lie in patches with ragged edges. A straight edge of more than one tile is a fault.
- Plants take after their region: dry in Ember Reach, white with frost in Pale Barrow.
- **The Neon Ossuary** is a dead city, not a clean future. Signs use letters that nobody can read, and one letter of each sign is always out. Each sign burns in one of four colours: magenta, blue, orange or violet. Lamp orange still means that somebody is home.
- Weather gets stronger and weaker over about two minutes. It falls in front of the darkness, so it never hides a warning on the ground.
- Pale Barrow is the brightest region, because snow gives light back. The strength of the darkness is `gloom` in `src/world/biome.ts`.
- Lightning in the sky is one soft swell of light at 20% strength, at least 11 seconds apart. Lightning that strikes water lights only that water. Never make either one a strobe.

### Water
Puddles and frozen ponds show what stands next to them (`src/Water.ts`).

- Everything that is sorted by its feet is mirrored. Do not paint a reflection by hand.
- Steps, monsters, dashes and rain leave rings. Ice has no rings and a duller reflection.
- Water takes the colour of the region, but stays darker and cooler than the ground around it.
- A puddle does not slow anyone, and hurts only when lightning has chosen it. It never touches rock, a campfire or a building.

### Ground that takes part
The rules are in `src/combat/Elements.ts` and `src/world/ground.ts`. The ground treats monsters and the wanderer alike.

| Ground | Where | What it does | How it shows |
|---|---|---|---|
| Storm water | Drowned Parish, Neon Ossuary | Carries lightning | Sparks run over the pool and its rim gets brighter for 1.25 s. The rim is the exact hit area |
| Ice | Pale Barrow | Whoever moves on it slides, and a lunge does not stop where it wants to | A frozen pond |
| Tall grass and reeds | Verdant Hollow, Drowned Parish | Hides the wanderer after 0.7 s without a swing, a dash or a hit. Monsters notice at 42% of their normal distance | The wanderer fades a little, and the HUD says "unseen" |
| Grass | Verdant Hollow | Burns. Candle flames and spent bullets can light it, and thickets carry the fire | Flames, then short burnt plants for 45 s |

### Scenery breaks
Plants, crystals, stones, broken pillars and signs break for whoever hits them: a swing, a shot, a lunge, a slam, or the feet of a boss. The rules are in `src/Decor.ts`, and the pieces in `src/Rubble.ts`.

| Thing | Light blows | Breaks into |
|---|---|---|
| Grass, reeds, ferns, vines | 1 | Leaves, and a stub that stays |
| Mushroom, lantern flower, frosted shrub | 1 | Caps, petals, ice |
| Crystal, stone, neon sign | 2 | Shards, rubble, glass |
| Pillar | 3 | Much rubble |

- A slam, a boss or an eruption breaks everything at once. A shot goes through scenery and does not slow down.
- It holds nothing. Breaking is for the pleasure of it, so it never pays breaths.
- Pieces fly away from the blow, bounce by their weight, lie for five seconds and fade. Light that belonged to the thing goes out with it.
- Cut grass does not hide anyone and does not burn.
- Everything stands again after a rest. Houses, landmarks, traps, chests and ground that burns do not break.

### Towns and landmarks
People lived here once. Some of them still answer the door, but nobody comes out.

- A **town** has a campfire, cobbles, crooked houses, and the landmark of the region. One town always stands two chunks from the start. Common monsters turn back at its edge. Bosses do not.
- One window of each house is lit in lamp orange. It is the only warm light besides a campfire.
- A knock (E) gets one line: the way to a lair, a shop or another town, or a warning. Places that people speak of go on the map.
- One door in each town, or two in a larger one, opens. A dark shape stands in lamp light and asks for one thing. See "Promises".
- A **landmark** also stands alone in the wild. It must be recognisable from its silhouette, and it carries one glow in the accent of its region.
- A building fades to glass when the wanderer stands behind it.
- Every region has its own idea of a home (`tools/art/towns.ts`). Do not make a region by painting the same house in another colour.

| Region | A home is |
|---|---|
| Verdant Hollow | A small hut under a drooping hat of moss |
| Violet Deep | A chapel with a spire that curls over, and crystals behind it |
| Ember Reach | An old oven of clay, still hot in its cracks |
| Pale Barrow | A gable on crossed bones, under snow down to the ground |
| Drowned Parish | A hut on stilts under an upturned boat |
| Neon Ossuary | Stacked rooms, cables and one sign |

| Landmark | Region | Story |
|---|---|---|
| The Kneeling Oak | Verdant Hollow | It knelt once, and could not get up. Shape: a tree on its knees, with its face under its own crown. |
| The Mute Bell | Violet Deep | They took out its tongue, and it learned to listen. Shape: a bell held still by two stone hands. |
| The Unpaid Pyre | Ember Reach | Someone sat down on it to settle a debt. Shape: a throne of firewood, and a scale that reached the ground. |
| The Winter Ribs | Pale Barrow | Whatever this was, the snow has not finished with it. Shape: a nave of ribs with a skull for a door. |
| The Ferry That Stayed | Drowned Parish | The ferryman waits for one more. Shape: a ferryman who outgrew his boat. |
| The Tower That Still Calls | Neon Ossuary | It asks if anyone is there. It has never stopped to listen. |

## 4. Light and layers
Draw order, from back to front. The values are in `src/depth.ts`.

1. Floor, ground cover, small drawings, water, rock shade, cliff face, rock top, rock cap
2. Ground light and attack warnings
3. Creatures, plants and the wanderer, sorted by their feet
4. Light shafts and fog
5. Darkness
6. Glows, shots and breaths
7. Floating motes, weather, blurred foreground ferns
8. The ash tree, the charms or the map, while one of them is open
9. Fire clouds
10. HUD

- Light on the ground goes below the characters, so it does not bleach them.
- Rock tops are drawn 54 px above the ground they stand on. Bodies stop before that edge (`SOUTH_REACH` in `src/world/collision.ts`), so nothing stands on a painted rock.
- Glows sit above the darkness, so a far light is visible before the thing that owns it.
- Snow gives light back, so campfires and the light of the wanderer are weaker on it. No light may turn the ground around it white.
- The darkness is clear around the player and closes at the screen edges. Do not add a global light.

### Fire clouds
A campfire answers whoever rests at it. Clouds of fire close over the screen from its edges, hold for 0.7 s, and open again from the middle (`src/FireClouds.ts`). They also carry the wanderer after death, on the way home and through fast travel, and hide the moment when the world changes.

- They are dark smoke with a burning rim and a few drawn curls. The screen gets dark and warm, never white.
- They come only when the player asks for them with E, by death, by R or by fast travel. Walking up to a fire never starts them.

## 5. The wanderer
- Large pale hood with a tip that droops like a wilted leaf and one mended seam, short blue cloak with torn points, thick red scarf, two large warm eyes in a dark face. The face is never shown, so the eyes carry all emotion.
- About 120 px tall on a 96 px tile. The scarf is simulated and shows speed and direction.
- The wanderer starts bare-handed. The first attack is a weak open-hand swing. Weapons come from shops, and must look found or repaired.
- The eyes are a separate sheet (`hero-eyes`), so any mood fits any pose. The rules for choosing a mood are in `src/expression.ts`.

| Mood | When |
|---|---|
| Calm, with blinks | Default |
| Angry | An enemy is close, or during an attack |
| Wide | A boss wakes, a chest bites, a watcher is sure, or an enemy is close and life is under 30% |
| Hurt | Just hit |
| Happy | Breath taken in, a purchase, or warm at a campfire |
| Sad | Life is under 30% |
| Tired | Seven seconds without moving |
| Asleep, eyes shut | Nine seconds seated at a fire |

The eyes also turn a little toward the closest threat.

## 6. Monsters
Monsters come from folklore about death, hunger and judgement. Use spirits, beasts and demons from stories. Do not use gods, prophets or saints that people worship today as enemies.

Every monster needs:
1. A bone face.
2. A near-black body with torn cloth, fur or root.
3. One accent colour, in the eyes and in one other place.
4. A name and a one-line story.

**One exaggerated shape each.** A common monster is built on one big idea, and everything else on it stays small:

| Monster | The shape |
|---|---|
| Preta | A round belly under a neck like a question mark |
| Vetala | Two great ears, which lie flat when it strikes |
| Corpse Candle | A wide cage of ribs with a flame in it |
| Rootling | A hill of moss behind a skull that is too large |
| Heike | A helmet with a crescent crest, and one huge claw |
| Tenaga | A fist like a boulder, and a straw hat |
| Drowned Hag | A bent hat, wider than she is |
| Church Grim | Chest and jaw on legs like needles |
| Jiangshi | A stiff coat like a coffin lid, with hands that hang |
| Penanggal | A storm of hair around a small face |

Monsters change expression too: calm while idle, wide when they notice the player, angry in a chase, a narrow wince when hit, and heavy lids after an attack. Monster faces are never cute.

### Common
| Name | Region | Source | Idea | Attack |
|---|---|---|---|---|
| Preta | Verdant, Ember | Hungry ghost of Indian and Buddhist tradition | Swollen belly, a throat too thin to swallow | Two short lunges |
| Vetala | Violet, Ember | Indian spirit that hangs in burial trees | A shroud that learned to fly | Two long swoops |
| Corpse Candle | Violet, Ember | Welsh death omen, a light that shows a funeral path | A ribcage used as a lantern | Two waves of slow flames, or a ring when close |
| Rootling | Verdant | Offspring of the Slavic Leshy | Forest rot that wears the skull of what it ate | Long charge, or a stamp when close |
| Heike | Pale, Drowned | Japanese crabs that carry the faces of drowned warriors | A crab-man with a scowl in his shell and one great claw | Two charges, or a slam. The shell halves damage until he attacks |
| Tenaga | Ember, Pale | Long-armed people of Japanese tales | One huge arm that did all the digging, one arm like a twig | A heavy slam with a long reach |
| Drowned Hag | Violet, Drowned | River witches such as Jenny Greenteeth | A bent hat, a hook nose, and light at her fingertips | Curses from far away, and a step through the dark |
| Church Grim | Pale | English and Nordic guardian dog, buried first in a new graveyard | A lean black hound with a skull for a face | Fast bites, in packs |
| Jiangshi | Neon | Hopping corpse of Chinese tales, held by a paper on its brow | A worker who died on shift. The card on the brow says that the shift goes on | Up to three hops with both arms out, or a slam |
| Penanggal | Neon | Flying head of Malay tales, which leaves its body at night | A head that left its body at the machine, and trails what it was wired to | Three sparks in a row from a distance, or a swoop |

### Rare
| Name | Where | Source | Idea | Attack |
|---|---|---|---|---|
| Hungry Reliquary | In place of 2 in 5 chests | Mimics, and boxes for holy remains | A chest that was buried empty and learned to wait | Up to three bites in a row, or a slam |
| The Fetch | Alone, away from the first campfire | Irish double, seen before a death | The wanderer, as the dark remembers them | Up to three cuts, a slam, and a step through the dark |

- A Hungry Reliquary uses the same painting as a real chest: a hunched lid and a small skull for a lock. It has no light, no sound and no name while it waits. The only sign is one breath about every four seconds. Never add another sign.
- The Fetch has the shape of the wanderer, but a bone mask, a grey scarf and a blade. It never wears red.
- **Those with a name.** A guard in a shut room and the prey of a promise are crowned, have a title, and show it over a bar like that of a boss.
- **Crowned monsters.** About one common monster in fourteen wears a floating bone crown. It is larger, tougher, and carries four times the breath.
- A monster that wakes calls the others near it. A hidden one does not answer.

### Bosses
Each region has one boss. A boss is about 2.5 times the height of the wanderer, and is a ruined authority, not a large animal.

| Name | Region | Source | Story |
|---|---|---|---|
| The Antlered Abbot | Verdant Hollow | Leshy, and the horned forest gods | A forest god that took vows and was buried in them. |
| The Unsleeping Choir | Violet Deep | Many-winged, many-eyed watchers of old visions | It was told to watch, and was never told to stop. |
| The Weigher of Hearts | Ember Reach | Ammit and the Egyptian weighing of the heart | Judge of a court that burned. The scales hang from his own horns. |
| The Headless Huntsman | Pale Barrow | The Irish Dullahan | A rider who hunts for his own head, and carries it to light the way. |
| The Drowned Matron | Drowned Parish | Witch trials by water | They hung a millstone on her to see if she would float. She walked back, and kept it. |
| The Brazen Overseer | Neon Ossuary | Talos, and the brazen heads that answered questions | It counted the workers in. It is still waiting to count them out. |

Bosses follow the rule of one exaggerated shape too:

| Boss | The shape |
|---|---|
| The Antlered Abbot | Antlers like a tree full of candles, on a hill of moss |
| The Unsleeping Choir | A long mask with three mouths, and one great eye in each of six wings |
| The Weigher of Hearts | Horns that are the beam of his own scales, over arms like pillars |
| The Headless Huntsman | A cloak like a storm, and a collar for a head that is not there |
| The Drowned Matron | A millstone worn as a collar, and a crown of reeds |
| The Brazen Overseer | A clock with legs, a small head and one huge stamp |

- The Huntsman calls Church Grims, and the Matron calls Drowned Hags. What a boss calls carries no breath, and leaves when the boss falls.

### The Obol Widow
She keeps the shops. She comes from the coin paid to the ferryman of the dead: two coins lie on her eyes, and she sells what the drowned were buried with. She is calm and dry, never friendly. She is paid in last breaths, which the drowned never had. The coins shine when she is paid and narrow when the player cannot pay.

Her one shape is a hill of a hood under a pack that is too large for her, with coins too large for her eyes and arms folded like the legs of a spider. Her counter is a coffin lid. Each weapon lies in an open hand of stone, which stays empty once it is sold.

Fire-coloured lanterns mark her shop as safe: common monsters turn back while the player is inside. Bosses do not.

### Guns
Every gun was dug up and mended with bone, cloth or iron. Each has a name and one short line. Names are plain and final: "Gravedigger", "Last Word".

### Relics
Each kind of boss leaves one weapon behind. It cannot be bought, and it asks for another way to fight.

| Relic | From | What it does | Grows with |
|---|---|---|---|
| The Vow | The Antlered Abbot | A crook. Longer, harder swings, and the slam sends a row of thorns through the floor | Hand |
| Vigil | The Unsleeping Choir | Slow eyes that turn toward the closest monster in sight | Iron |
| The Due | The Weigher of Hearts | A thrown pan that cuts on the way out and on the way back. There is one, so the hand is empty until it returns | Iron |
| The Halter | The Headless Huntsman | Calls a horse of cold fire that runs through everything in a line | Iron |
| The Kettle | The Drowned Matron | A thrown pot that boils the ground four times where it lands | Iron |
| The Last Wire | The Brazen Overseer | A telephone that spits lightning. It leaps from the first monster to three more | Iron |

- A relic keeps the material of its boss, but it glows with the wanderer's fire. Only the thorns, the horse and the boiling ground keep the colour of their boss.
- When the same kind of boss dies again, its relic is tempered: 15% more damage each time. The HUD shows this as `+1`.
- Vigil never turns toward a Hungry Reliquary that hides.
- The relic rises from the body, hangs in the air, then goes to the wanderer.
- `src/combat/relics.test.ts` checks that no weapon ends a boss fight in less than 15 seconds at a ready level.

### Last breaths
Everything that dies lets go of one last breath: a pale flame with a curling tail. The wanderer carries them. There is no other money in the cave. Breaths buy guns from the Obol Widow and levels at a campfire. At death the wanderer drops all of them in one place.

### Chests and traps
Chests stand against walls and hold breaths, and sometimes an ember or a charm. Traps are older than the monsters, and do not care who steps on them: a clever player lures monsters over them. The rules are in `src/combat/Traps.ts`, and the placement in `src/world/secrets.ts`.

| Trap | Looks like | Warning | Then |
|---|---|---|---|
| Stone mouth | A plate in the floor, and a face in the wall above it | The plate clicks and the face lights up, 0.32 s | Three darts along the line |
| Grave teeth | A ring of bone tips in a crack | The tips shake and rise, 0.5 s | The teeth shut. The ring is the hit area |
| The Lidless | A grave marker that is mostly one eye, with lashes of stone, and a cone of light that sweeps | The eye goes white and the light follows, 0.55 s | A heavy dart, and every monster near it wakes |

- A blow or a bullet shuts the eye of the Lidless for seven seconds. Rock blocks its light.
- Someone who keeps running gets past the mouth and the teeth. Standing still is the mistake.
- No plant, chest or trap covers another trap. There are no traps or chests within eight cells of a campfire or shop, within twelve of the middle of a town, or in a lair.
- Blaze lies only against walls in Ember Reach, so there is always a way past. Monsters do not mind it.

### Shut rooms
Some rooms were walled up. A cracked wall shows black gaps with a little warm light at the foot, because the air behind it is warmer. A slam breaks it at once, light swings and bullets take longer. It has no icon and no hint, except on the map of someone who wears the Glass Eye.

- Behind it is one of three things: a stone with one carved line and an ember, a chest with a charm, or a guard with a title who holds both.
- Carved lines hint at what happened here. They never explain it. Add new ones in `src/world/vaults.ts`.

### Promises
A promise is what somebody behind a door asks for: bring back a keepsake from a landmark, light a cold fire, end what lives in a lair, or put a crowned husband to rest. The rules are in `src/world/quests.ts`.

- The ask is one or two sentences and a direction. The thanks are never happy.
- The HUD shows only the closest promise, small, under the depth. The reward is a charm, or an ember once all charms are found.
- A keepsake is a small object from a home. It glows in the colour of breath.

### Charms
A charm is something small on a cord, worn under the cloak. There are sixteen, and three can be worn (`src/combat/charms.ts`). They change only at a campfire.

- Each one is a plain object with one sad line, and changes how the wanderer fights or walks. Do not add one that only makes a number larger if another rule could do the job.
- On the rack, a charm that is not yet found is a dark shape on its peg.

### The map
Tab unfolds the map anywhere. At a burning fire it comes after the ash tree and the charms. It is old parchment with burnt edges, and the wanderer draws it in ink while walking (`src/Chart.ts`).

- Floor is one ragged ink shape with a thin wash in the colour of its region. Places are small ink drawings. Only fires, promises and coins have strong colour.
- What is known from hearsay is half as dark as what was seen.
- At a campfire, the map is also the way to every other lit fire: choose one, and step through the ash. Fast travel rests the wanderer, so it wakes common monsters too.

### The deeper dark
Everything gets stronger with distance from the first campfire, without a limit (`src/combat/threat.ts`). The HUD shows the **dread** of the place: the level at which a wanderer has kept up. It turns red when the wanderer is more than ten levels behind.

The loop is: fight out from a campfire, come back with the breaths, burn them, rest, and go again. Resting wakes every common monster. `src/combat/grind.test.ts` checks that one campfire is enough to catch up in 1 to 18 loops, and `src/combat/bout.test.ts` plays fights at ready and unready levels. Run both when a number changes.

### Campfires
A campfire is a ring of stones with a sword left standing in it. The flames are flat drawn tongues, one tone inside the other.

- **E** rests: it saves, heals, fills the lamp, lets the scenery grow back and wakes the dark again. At a cold fire it lights the fire first. Nothing of this happens before the player presses it.
- **Tab** opens the ash tree, then the charms, then the map. It never rests. A cold fire only has the map.
- After a rest, the wanderer sits beside the fire with both hands held out to it, and falls asleep after nine seconds. A game starts this way too. Any move, swing, shot or hit gets them up at once.
- A new level gives only the life it adds, so levels do not replace a rest.

### The ash tree
A campfire shows the ash tree: dead wood with fire between its roots. The rules are in `src/combat/skills.ts`, and the shape in `src/treeShape.ts`.

| Limb | Root (levels, paid in breaths) | Limb (skills, paid in embers) |
|---|---|---|
| Flame | Life | Healing and survival |
| Hand | Bare-handed damage | The combo |
| Iron | Gun damage | Guns |
| Shade | Damage taken, breath gained, speed, dash | Movement and traps |

- **Roots** take 50 levels each, 200 in total. Each level costs more than the one before. After 25 in one root, a level gives half as much.
- **Limbs** hold six skills each. A skill costs one ember. The wanderer gets an ember for every fifth level, for each boss, for each dead Reliquary, and from one chest in five.
- A skill is a bone carving in a bone ring. It holds a little fire, and reads at 60 px.
- Fire climbs the limb as skills are kindled. An unlit limb stays cold and blue.
- Names have at most three words. The second line is a saying, and the third line states the effect.

### Lamp oil
The small flames under the life bar are sips of lamp oil. A sip takes 0.6 s, slows the wanderer, and is lost if they are hit or dash. Resting fills the lamp.

## 7. Motion and combat language
Nothing slides. Every body has weight, and every move has a cause, a peak and an end.

### How a move is built
| Step | Rule | Hero swing | Monster attack |
|---|---|---|---|
| Anticipation | The body coils against the direction of the move. Short for the player, long for monsters. | 32 ms | 0.5 s or more, held and shaking |
| Smear | One or two frames, stretched and dragged like wet paint. The hand is drawn several times. | 20 ms | First third of the strike |
| Contact | The strongest pose, low and wide. It is held longest. | 72 ms, 120 ms for the slam | Middle of the strike |
| Follow-through | The body goes past the target. Cloth arrives late and swings past it. | 95 ms | 0.3 s |
| Settle | A small move the other way, then rest. | 90 ms | Tired face |

- **Line of action.** A body bends in one curve from the feet to the head. A straight body means stone. `bend`, `stretch` and `smear` in `src/warp.ts` do this for the whole drawing.
- **Volume stays the same.** What gets shorter gets wider.
- **Timing is uneven.** Fast frames are short and strong poses are held. Never give all frames of an action the same length.
- **Fast out, slow in.** Dashes and lunges cover most of the distance in the first frames.
- **Feet grip the ground.** The run frame follows the distance travelled, not the clock.
- **Turning passes through the front view.** Bodies do not flip like paper.
- **Cloth is late.** The scarf is simulated in `src/motion.ts` and shows every start, stop and turn. Give painted cloth a `drag` value.
- **Hits have a direction.** The spray, recoil and lean all follow the blow. A frozen target shakes for the length of the freeze.
- **The three-hit combo** goes down, up, then a leap and slam. The slam does double damage and pushes far.
- **Ink burst.** Black, then white, then loose strokes. Only for the slam, a kill and a hit on the player. Keep it near the target and smaller than a common monster. An eruption wider than 130 px is half transparent, so the fighters stay visible. Never flash the full screen. The slow light of a storm and the fire clouds are the only exceptions.

### Rules of the fight
- **Every attack warns first.** The eyes flare to white and the body pulls back. Warnings last at least 0.5 s for common monsters. When one attack has several strikes, each later one warns for 60% of that time.
- **The aim locks** at 70% of the warning, so a dodge at the right moment works.
- **Ground attacks** show a rune circle in the accent colour. The circle is the exact hit area.
- **Common monsters weave** while they are far away, so they do not walk straight into a gun.
- **A thin bar** in the accent colour shows over a common monster that is hurt. An unhurt one shows nothing.
- **At half health** a boss gets faster and gains one new attack.
- **Parry.** The first swing of a combo turns a lunge or a slam aside in the last 0.17 s of its warning, or while a lunge is on its way. The next blow on an open enemy does 2.6 times its damage. A common monster opens at once, and a boss after three parries. A swing also sends shots back. A parry shows a ring of light and rings like a bell.
- **Impact** freezes the picture, covers the target with a pale veil that keeps its drawing visible and pushes the camera in by at most 3.5%. A monster flashes at most twice a second, so fast guns do not make it strobe. Keep shakes short, and save the large one for a boss death.
- **Death** is the same for everyone: the body sinks and burns away into its own accent colour. No blood, no gore.
- Idle things still move: cloth, breath, flame, grass. Nothing on screen is fully still except stone.

## 8. Sound
All sound is made in the browser by `src/audio/`, from oscillators and noise. There are no audio files.

- **The cave answers.** Every sound has echo. Large and holy things get the most.
- **Regions** each have air, a drone and small events: water and roots in Verdant Hollow, glass and far voices in Violet Deep, a low rumble and embers in Ember Reach, a thin wind and far wolves in Pale Barrow, frogs and drips in Drowned Parish, a mains hum and far machines in the Neon Ossuary. They fade with the light of the region. Rain and thunder follow the weather, and steps sound of water, snow or grass.
- **Every monster has a throat.** `src/audio/voices.ts` gives each one a pitch, a mouth, a growl and some breath. The same seven cries exist for all: idle, notice, warn, strike, hurt, death and roar. The player must be able to hear an attack from off the screen.
- **Voices are animal or human, never electronic.** This is true for the Neon Ossuary too: the throat is human, and only the room around it hums. Pitch always moves, and the mouth opens and closes over the cry.
- **Bosses roar** when they wake and at half health, and the music drops under the roar. Every boss can be heard walking, and the Huntsman gallops. The Choir is silent, because it floats.
- **Traps have no throat.** They click, scrape and ring like stone and metal, and the click comes before the harm.
- **Guns** are told apart by length: the Litany is a dry tap, the Last Word is a door closing.
- **Boss music** opens with drone and drum, and the melody enters in the third bar. At half health it gets faster and gains a second voice. Ambience drops while it plays.

| Voice | Character |
|---|---|
| Preta | A moan through a throat too thin |
| Vetala | A shriek of torn cloth |
| Corpse Candle | Mostly breath, with a small bell |
| Rootling | Boar and rotten wood |
| Hungry Reliquary | A hinge, a wet throat, and a coin that rings false |
| The Fetch | The wanderer's own breath, slightly wrong |
| Heike | Shell on shell, and a battle cry made of bubbles |
| Tenaga | Deep, slow and out of breath |
| Drowned Hag | A laugh that starts under water |
| Church Grim | A dog heard through a church wall |
| Jiangshi | A long breath, let out in short pushes |
| Penanggal | A woman singing far away, with a loose wire in her throat |
| The Antlered Abbot | A stag bellow with a second call on top |
| The Unsleeping Choir | Many mouths that do not agree on the note |
| The Weigher of Hearts | Crocodile, lion and hippopotamus in one chest |
| The Headless Huntsman | A horse and its rider scream together |
| The Drowned Matron | An old woman, and the river that speaks through her |
| The Brazen Overseer | A brass horn that calls the shift, with a man inside it |

| Boss | Music |
|---|---|
| The Antlered Abbot | A slow procession in three, with a reed voice |
| The Unsleeping Choir | Glass bells in five that never come to rest |
| The Weigher of Hearts | A limping march in seven, with drums and horns |
| The Headless Huntsman | A gallop in six, with a horn that nobody answers |
| The Drowned Matron | A slow lullaby in four, with a reed voice and a late last beat |
| The Brazen Overseer | The beat of a machine hall in four, with a horn that is always on time |

## 9. Words
- Short, plain, old. No jokes, no modern words, no exclamation marks.
- In the Neon Ossuary, use the plain words of work: shift, card, door, line, wire. Do not name brands or real devices of today.
- Bosses have titles, not personal names: "The Weigher of Hearts".
- Death reads "THE DARK KEEPS YOU". A boss death reads "LAID TO REST".
- A hint teaches one key, in the colour of breath, only while it is of use. It goes for good once the player has done it, or after 14 seconds on the screen. There are three: parry, charms and the map (`src/hints.ts`).
- Text uses a serif face in pale blue-white. HUD text stays small and leaves the centre of the screen empty.

## 10. Making new art
1. Add the sheet size to `SHEETS` in `src/art.ts`. Set `ground` to the row where the subject touches the floor.
2. Write the painter in `tools/art/`. Use `lit()` for each body: it adds the ink outline, the shadow shape and the broken highlight. Parts that overlap get their own `lit()`, so a line falls between them. Use `eye()` for monster eyes, `plant()` for the foot of a plant and `dissolve()` for death. Build bodies from `shape()` (a smooth closed form), `rope()` (a limb through joints) and `crease()` (a drawn inner line).
3. Set the stroke size for the sheet in `BRUSH` in `tools/art/build.ts`. The default is 1. Use a larger brush for larger subjects, and `null` for pure light.
4. Run `npm run art -- <sheet>`. Every sheet goes through `paintOver()` in `tools/art/brush.ts`, which turns smooth shading into flat tones and draws a line where a light and a dark colour meet. The line changes on every second frame, like hand-drawn animation. Ground sheets are painted straight in `terrain.ts` and `covers.ts`.
5. Check the result at `/art.html`, then in the game in all six regions.

Monster sheets have 8 columns and 6 rows: calm movement, warning (6 to pull back, 2 that shake), strike (2 smears, 3 held, 3 follow-through), angry movement, single expressions (2 alert, 2 pain, 2 tired, 2 blink), and death. The poses are in `tools/art/creature.ts`. The poses of the wanderer are keyframes in `src/heroPose.ts`. Monsters face right, and the game mirrors them.

`npm run art` prints `CUT` when a pose leaves its drawing area. Change the pose until it does not.

Keep each subject inside its frame, including glow. A cut glow shows as a straight edge in the dark.
