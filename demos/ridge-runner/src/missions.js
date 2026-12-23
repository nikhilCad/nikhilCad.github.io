/**
 * The campaign. Positions are [x, z] or [x, z, metres above ground] in the game tile; x runs east, z runs south.
 * A step ends when its goal is met. A step with `start` is a checkpoint: a retry begins there with full weapons,
 * so its `spawn` must place everything that the rest of the mission needs.
 */
const VALLEY = [[12670, 12300, 210], [12640, 14000, 200], [13060, 15600, 190], [13270, 17200, 190], [12890, 18900, 200], [12470, 20600, 220]];
const HQ = 'HQ';
const LEAD = 'Ibex Lead';
const ATLAS = 'Atlas';

/** Three trucks and a flak carrier on the road to Grindelwald. */
function column(combat, tag, start) {
  const route = combat.world.features.routes.grindelwald;
  for (let i = 0; i < 3; i++) combat.addSurface('truck', { route, start: start + i * 75, speed: 21, tag });
  combat.addSurface('flak', { route, start: start - 80, speed: 21 });
}

export const MISSIONS = [
  {
    id: 'valley',
    title: 'Valley Run',
    place: 'Lauterbrunnen',
    sun: 'morning',
    weather: 0,
    par: 150,
    brief: 'First flight in the new jet. Follow the gates up the Lauterbrunnen valley, past the Staubbach fall, and stay below the rim. Then climb out and shoot down the target drones.',
    learn: 'Flying, gates, first shots',
    steps: [
      {
        start: { at: [11200, 9300], y: 700, to: [12700, 12300] },
        goal: { gates: VALLEY, ceiling: 650 },
        text: 'Fly through the gates',
        radio: [[LEAD, 'Ibex Two, follow the gates up the valley.'], [LEAD, 'Stay low. The radar on the rim must not see you.']],
      },
      {
        goal: { reach: [16500, 15800, 700], radius: 1400 },
        text: 'Climb out over Kleine Scheidegg',
        radio: [[LEAD, 'Good flying. Burner now, climb left over the ridge.']],
      },
      {
        start: { at: [14600, 15000], above: 700, to: [17600, 13500] },
        goal: { kill: 'drone' },
        text: 'Destroy the drones',
        radio: [[LEAD, 'Two drones ahead. Hold them in the circle until you have a lock, then fire.']],
        spawn: (c) => c.addJets(2, { at: [17900, 13400], above: 700, to: [21000, 12500], skill: 'rookie', tag: 'drone', label: 'DRONE' }),
      },
    ],
  },
  {
    id: 'thun',
    title: 'Uninvited',
    place: 'Lake Thun',
    sun: 'noon',
    weather: 0,
    par: 200,
    brief: 'Two unknown aircraft crossed the border and do not answer. Meet them over Lake Thun before they reach Interlaken. More may follow.',
    learn: 'Dogfights, missiles, flares',
    steps: [
      {
        start: { at: [11600, 5600], y: 900, to: [6500, 7600] },
        goal: { reach: [7200, 7200, 600], radius: 1800 },
        text: 'Fly to the lake',
        radio: [[HQ, 'Ibex Two, two contacts over the lake, heading for Interlaken.'], [HQ, 'Identify them, and be careful.']],
      },
      {
        goal: { kill: 'one' },
        text: 'Shoot down the intruders',
        radio: [[HQ, 'They are painting you. You are cleared to fire.']],
        spawn: (c) => c.addJets(2, { at: [5000, 9600], above: 700, to: [8000, 7000], skill: 'rookie', tag: 'one', relentless: true }),
      },
      {
        start: { at: [6800, 7300], above: 700, to: [10500, 6200] },
        goal: { kill: 'two' },
        text: 'Stop the second pair',
        radio: [[HQ, 'Second pair from the east, above the town. These two know what they are doing.']],
        spawn: (c) => c.addJets(2, { at: [13200, 4600], above: 900, to: [9500, 5600], skill: 'regular', tag: 'two', relentless: true }),
      },
    ],
  },
  {
    id: 'escort',
    title: 'Atlas',
    place: 'Grindelwald to Interlaken',
    sun: 'dawn',
    weather: 0,
    par: 260,
    brief: 'A transport with wounded people is on its way from Grindelwald to Interlaken airfield. It is slow and has no weapons. Stay close and keep the fighters away from it.',
    learn: 'Protecting a friendly aircraft',
    protect: 'atlas',
    steps: [
      {
        start: { at: [21600, 13300], above: 750, to: [17500, 11900] },
        goal: { arrive: 'atlas' },
        text: 'Protect the transport',
        radio: [[ATLAS, 'Ibex, Atlas here. Glad to see you. We follow the valley to Interlaken.'], [LEAD, 'Stay with Atlas. Do not chase anyone far.']],
        spawn: (c) => c.addTransport({ tag: 'atlas', path: [[20700, 12500, 560], [17200, 11800, 520], [13900, 11400, 480], [11700, 9800, 430], [10600, 7600, 330], [9700, 5900, 260]] }),
        events: [
          { at: 14, radio: [[HQ, 'Two fighters from the north, over the First ridge.']], spawn: (c, m) => c.addJets(2, { at: [19600, 8600], above: 700, to: [18200, 11800], skill: 'rookie', quarry: m.unit('atlas'), relentless: true }) },
          { at: 46, radio: [[ATLAS, 'More of them, coming down from the south!']], spawn: (c, m) => c.addJets(2, { at: [13200, 14600], above: 700, to: [14000, 11500], skill: 'regular', quarry: m.unit('atlas'), relentless: true }) },
        ],
      },
      {
        goal: { clear: true },
        text: 'Clear the sky over the airfield',
        radio: [[ATLAS, 'Atlas is on final. Thank you, Ibex.']],
      },
    ],
  },
  {
    id: 'radar',
    title: 'Blind Spot',
    place: 'Männlichen',
    sun: 'morning',
    weather: 1,
    par: 210,
    loadout: 'mixed',
    brief: 'The enemy has put a radar on the Männlichen ridge. It sees everything above the valley rims. Stay behind the mountains until you are close, then destroy it and its launcher.',
    learn: 'Hiding from radar, ground attack',
    steps: [
      {
        start: { at: [9500, 7300], above: 260, to: [12000, 10600] },
        goal: { gates: [[11400, 10300, 190], [12600, 11900, 190], [12600, 13700, 200]], ceiling: 700 },
        hidden: 5,
        text: 'Approach in the radar shadow',
        radio: [[HQ, 'The radar stands on the ridge east of Lauterbrunnen.'], [HQ, 'When you hear it tick, it sees you. Get below the rim.']],
        spawn: (c) => {
          c.addSurface('radar', { at: [15483, 13461], tag: 'site' });
          c.addSurface('sam', { at: [15330, 13720], tag: 'site' });
          c.addSurface('flak', { at: [15560, 13200] });
        },
      },
      {
        start: { at: [12700, 12700], above: 300, to: [12950, 15400] },
        goal: { kill: 'site' },
        text: 'Destroy the radar and the launcher',
        radio: [[LEAD, 'You are under it. Climb over the rim, lock, fire, and dive again.']],
        spawn: (c, m) => {
          if (m.unit('site')) return;
          c.addSurface('radar', { at: [15483, 13461], tag: 'site' });
          c.addSurface('sam', { at: [15330, 13720], tag: 'site' });
          c.addSurface('flak', { at: [15560, 13200] });
        },
      },
      {
        goal: { reach: [10700, 6500, 400], radius: 1800 },
        text: 'Return to Interlaken',
        radio: [[HQ, 'The screen is dark. Good work. Fighters are on the way, go home.']],
        spawn: (c) => c.addJets(2, { at: [19500, 11500], above: 700, to: [15000, 12000], skill: 'regular', relentless: true }),
      },
    ],
  },
  {
    id: 'sams',
    title: 'Gauntlet',
    place: 'Grindelwald valley',
    sun: 'noon',
    weather: 1,
    par: 260,
    loadout: 'mixed',
    brief: 'Three launchers close the valley to Grindelwald. Rock stops a missile better than flares: when one is in the air, put a ridge between you and it.',
    learn: 'Terrain masking, flares',
    steps: [
      {
        start: { at: [10700, 8000], above: 350, to: [12500, 11200] },
        goal: { kill: 'west' },
        text: 'Destroy the launcher at Burglauenen',
        radio: [[HQ, 'Three launchers in the valley. Take them one at a time.'], [LEAD, 'Pop up, fire, get down. Do not fly straight above the rim.']],
        spawn: (c) => {
          c.addSurface('sam', { at: [16100, 11650], tag: 'west' });
          c.addSurface('flak', { at: [15900, 11500] });
        },
      },
      {
        start: { at: [14100, 11300], above: 450, to: [17000, 11700] },
        goal: { kill: 'east' },
        text: 'Destroy the two launchers at Grindelwald',
        radio: [[HQ, 'One down. The other two cover each other near Grindelwald.']],
        spawn: (c) => {
          c.addSurface('sam', { at: [20600, 11500], tag: 'east' });
          c.addSurface('sam', { at: [21900, 12700], tag: 'east' });
          c.addSurface('flak', { at: [21200, 12100] });
          c.addSurface('flak', { at: [20300, 11900] });
        },
      },
      {
        goal: { clear: true, air: true },
        text: 'Shoot down the patrol',
        radio: [[HQ, 'The valley is open. A patrol from the Eiger wants to close it again.']],
        spawn: (c) => c.addJets(2, { at: [19500, 15200], above: 900, to: [20800, 12500], skill: 'regular', relentless: true }),
      },
    ],
  },
  {
    id: 'convoy',
    title: 'Whiteout',
    place: 'Road to Grindelwald',
    sun: 'morning',
    weather: 3,
    par: 240,
    loadout: 'strike',
    brief: 'A supply convoy uses the snowstorm to reach Grindelwald unseen. Find it on the valley road and stop it before the trucks arrive. You will not see far, so trust the radar and the map.',
    learn: 'Bad visibility, moving targets',
    steps: [
      {
        start: { at: [10270, 9610], above: 420, to: [11750, 10870] },
        goal: { kill: 'front' },
        text: 'Destroy the first group of trucks',
        lose: 'front',
        radio: [[HQ, 'Three trucks and a gun carrier on the road past Zweilütschinen. More are behind them.'], [LEAD, 'Follow the road, and mind the walls. The valley is narrow.']],
        spawn: (c) => column(c, 'front', 6800),
      },
      {
        start: { at: [11750, 10870], above: 420, to: [13270, 11380] },
        goal: { kill: 'rear' },
        text: 'Destroy the second group',
        lose: 'rear',
        radio: [[HQ, 'First group is burning. The second is coming up the same road.']],
        spawn: (c) => column(c, 'rear', 8400),
      },
      {
        start: { at: [15000, 11000], above: 900, to: [17500, 11200] },
        goal: { clear: true, air: true },
        text: 'Shoot down the escort',
        radio: [[HQ, 'The convoy is finished. Its escort arrives late, two fighters.']],
        spawn: (c) => c.addJets(2, { at: [19800, 10400], above: 900, to: [16500, 11700], skill: 'regular', relentless: true }),
      },
    ],
  },
  {
    id: 'ace',
    title: 'North Face',
    place: 'Eiger',
    sun: 'dusk',
    weather: 0,
    par: 240,
    brief: 'Their best pilot patrols the Eiger north face at sunset. Nobody has come back from a fight there. The wingmen protect him, so deal with them first.',
    learn: 'A fight against an ace',
    steps: [
      {
        start: { at: [15600, 11900], above: 800, to: [19500, 14600] },
        goal: { kill: 'wing' },
        text: 'Shoot down the wingmen',
        radio: [[HQ, 'Three contacts at the Eiger. The one in the middle is the ace.'], ['Corvo', 'Another one. Come closer, little Ibex.']],
        spawn: (c) => {
          c.addJets(1, { at: [20000, 14700], above: 900, to: [17000, 12800], skill: 'ace', tag: 'ace', label: 'CORVO', relentless: true });
          c.addJets(2, { at: [19300, 14300], above: 900, to: [17000, 12800], skill: 'veteran', tag: 'wing', relentless: true });
        },
      },
      {
        start: { at: [17300, 13200], above: 900, to: [20000, 14900] },
        goal: { kill: 'ace' },
        text: 'Shoot down Corvo',
        radio: [['Corvo', 'Only you and me now.'], [LEAD, 'He turns tighter than you. Use the mountain, and make him waste his missiles.']],
        spawn: (c, m) => {
          if (!m.unit('ace')) c.addJets(1, { at: [20000, 14900], above: 900, to: [17300, 13200], skill: 'ace', tag: 'ace', label: 'CORVO', relentless: true });
        },
      },
    ],
  },
  {
    id: 'joch',
    title: 'Top of Europe',
    place: 'Jungfraujoch',
    sun: 'dawn',
    weather: 2,
    par: 330,
    loadout: 'strike',
    brief: 'The enemy commands everything from a bunker on the Jungfraujoch, 3,500 metres up. Go in through the Lauterbrunnen valley under the storm, break the defences, destroy the bunker, and get out.',
    learn: 'Everything at once',
    steps: [
      {
        start: { at: [11200, 9300], above: 400, to: [12700, 12300] },
        goal: { gates: [[12670, 12300, 210], [13060, 15600, 200], [12890, 18900, 220]], ceiling: 800 },
        hidden: 7,
        text: 'Go up the valley below the radar',
        radio: [[HQ, 'This is the one, Ibex. End it on the Joch.'], [LEAD, 'Same valley as your first flight. You know every rock.']],
        spawn: (c) => c.addSurface('radar', { at: [11764, 19487], tag: 'murren' }),
      },
      {
        start: { at: [13900, 16900], above: 1500, to: [16500, 18800] },
        goal: { kill: 'guard' },
        text: 'Destroy the launchers on the Joch',
        radio: [[LEAD, 'Climb now. The launchers sit on the snow left and right of the station.']],
        spawn: (c) => {
          c.addSurface('sam', { at: [18550, 20250], tag: 'guard' });
          c.addSurface('sam', { at: [19350, 20650], tag: 'guard' });
          c.addSurface('flak', { at: [18900, 20420] });
          c.addSurface('bunker', { at: [18904, 20720], tag: 'bunker', yaw: 0.5 });
          c.addJets(2, { at: [19800, 17600], above: 900, to: [17000, 18500], skill: 'rookie', relentless: true });
        },
      },
      {
        start: { at: [16200, 17600], above: 900, to: [18904, 20720] },
        goal: { kill: 'bunker' },
        text: 'Destroy the command bunker',
        radio: [[HQ, 'The way is free. Put everything you have into the bunker.']],
        spawn: (c, m) => {
          if (!m.unit('bunker')) c.addSurface('bunker', { at: [18904, 20720], tag: 'bunker', yaw: 0.5 });
          c.addJets(2, { at: [21500, 18500], above: 900, to: [18500, 19500], skill: 'regular', relentless: true });
        },
      },
      {
        goal: { reach: [12900, 14500, 500], radius: 1600 },
        limit: 110,
        text: 'Escape down the valley',
        radio: [[HQ, 'Direct hit! The whole ridge is coming down. Get out of there!'], [LEAD, 'Burner, Ibex, burner! Back into the valley!']],
      },
    ],
  },
];
