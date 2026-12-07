import dog from './model/dog.js';

import * as reader from './model/reader.js';

// Level presentation and puzzle rules.
// - title: the secret name, revealed only when the sculpture is complete.
// - defaultView: starting yaw/pitch in radians.
// - colorNames: neutral gem names for the UI (the palette's own names would
//   give the picture away, e.g. "pink tongue").
// - secret: surface voxels spelling a hidden word, here the name lettered on
//   the cushion. They wear the cushion color until the victory sweep.
export const levels = [
  {
    ...dog,
    defaultGems: 800,
    maxGems: 800,
    patchColors: dog.palette.map((_, i) => i),
    openingColors: [2, 3, 4, 5, 7], // ear shading, eyes, nose, tongue, toy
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
    theme: 'reading-room',
    defaultGems: 2380,
    title: 'Mia',
    winTitle: 'One more chapter, Mia!',
    icon: '📖',
    hiddenTitle: 'Mystery',
    defaultView: { yaw: 0.48, pitch: 0.29 },
  },
];
