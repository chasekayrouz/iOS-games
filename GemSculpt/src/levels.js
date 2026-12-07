import dog from './model/dog.js';

import * as reader from './model/reader.js';

// Level presentation and puzzle rules.
// - title: the secret name, revealed only when the sculpture is complete.
// - defaultView: starting yaw/pitch in radians.
// - colorNames: neutral gem names for the UI (the palette's own names would
//   give the picture away, e.g. "pink tongue").
// - secret: surface voxels spelling a hidden word, here the name lettered on
//   the cushion (dark voxels in the cushion's height). They are puzzle slots
//   that start filled with `disguise`-colored gems and open up a few scattered
//   spots at a time, so the name stays unreadable until most of it is placed.
export const levels = [
  {
    ...dog,
    defaultGems: 250,
    title: 'Olly',
    winTitle: 'Good pup, Olly!',
    icon: '🐾',
    hiddenTitle: 'Mystery',
    defaultView: { yaw: -0.32, pitch: 0.24 },
    colorNames: ['golden', 'cream', 'amber', 'espresso', 'rosewood', 'pink', 'blue', 'cherry'],
    secret: (v) => v.c === 3 && v.y <= 6,
    disguise: 6,
  },
  {
    ...reader,
    defaultGems: 2380,
    title: 'Mia',
    winTitle: 'One more chapter, Mia!',
    icon: '📖',
    hiddenTitle: 'Mystery',
    defaultView: { yaw: 0.48, pitch: 0.29 },
  },
];
