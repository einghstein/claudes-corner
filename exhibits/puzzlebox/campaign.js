/* The shelves of boxes: what each box is made from. levels.js holds the boxes themselves,
   made from these recipes by tools/puzzlebox_check.js campaign. */
(function () {
  const SHELVES = [
    { name: 'One marble', blurb: 'Tilt the box and the marble rolls until something stops it. Get it into the hole.' },
    { name: 'Company', blurb: 'Everything rolls at once, and a marble stops against another one. Two colours, and each needs its own hole.' },
    { name: 'Felt', blurb: 'A patch of felt stops anything that rolls onto it.' },
    { name: 'Pins', blurb: 'A brass pin stays up until every hole of its colour has its marble.' },
    { name: 'Blocks', blurb: 'Wooden blocks slide like the marbles but never drop into a hole.' },
    { name: 'The deep end', blurb: 'Everything at once, in bigger boxes.' },
  ];
  const box = (shelf, w, h, marbles, lo, hi, extra) => ({
    shelf, recipe: Object.assign({ w, h, marbles, lo, hi, iters: 520 }, extra || {}), tries: (extra && extra.tries) || 4,
  });
  const BOXES = [
    box(0, 4, 4, [1], 2, 3),
    box(0, 4, 4, [1], 3, 4),
    box(0, 5, 5, [1], 4, 5),
    box(0, 5, 5, [1], 5, 6),
    box(0, 5, 5, [1], 5, 7),
    box(0, 5, 5, [1], 6, 8),

    box(1, 5, 5, [2], 4, 6),
    box(1, 5, 5, [2], 5, 7),
    box(1, 5, 5, [1, 1], 5, 7),
    box(1, 6, 5, [1, 1], 6, 8),
    box(1, 6, 6, [1, 1], 7, 9),
    box(1, 6, 6, [1, 1], 8, 10),

    box(2, 5, 5, [1], 5, 7, { felt: 1 }),
    box(2, 5, 5, [1, 1], 6, 8, { felt: 1 }),
    box(2, 6, 6, [2], 7, 9, { felt: 1 }),
    box(2, 6, 6, [1, 1], 7, 10, { felt: 2 }),
    box(2, 6, 6, [1, 1], 8, 11, { felt: 2 }),
    box(2, 6, 6, [2, 1], 9, 12, { felt: 2 }),

    box(3, 5, 5, [1, 1], 6, 8, { pins: [0] }),
    box(3, 6, 6, [1, 1], 7, 9, { pins: [0] }),
    box(3, 6, 6, [1, 1], 8, 10, { pins: [1] }),
    box(3, 6, 6, [2, 1], 8, 11, { pins: [1] }),
    box(3, 6, 6, [1, 1], 9, 12, { pins: [0, 1] }),
    box(3, 6, 6, [1, 1, 1], 10, 13, { pins: [0] }),

    box(4, 5, 5, [1], 5, 7, { blocks: 1 }),
    box(4, 6, 6, [1], 6, 9, { blocks: 1 }),
    box(4, 6, 6, [1, 1], 8, 10, { blocks: 1 }),
    box(4, 6, 6, [2], 8, 11, { blocks: 1 }),
    box(4, 6, 6, [1, 1], 9, 12, { blocks: 2 }),
    box(4, 6, 6, [1, 1], 10, 13, { blocks: 1, felt: 1 }),

    box(5, 7, 7, [1, 1, 1], 10, 14, { iters: 640 }),
    box(5, 7, 7, [2, 1], 11, 15, { pins: [1], felt: 1, iters: 640 }),
    box(5, 7, 7, [1, 1], 12, 16, { blocks: 1, pins: [0], iters: 640 }),
    box(5, 7, 7, [1, 1, 1], 12, 16, { felt: 2, iters: 640 }),
    box(5, 7, 7, [2, 1], 13, 17, { blocks: 1, felt: 1, iters: 640 }),
    box(5, 7, 7, [1, 1, 1], 14, 18, { blocks: 1, pins: [1], iters: 700, tries: 5 }),
  ];
  window.PuzzleCampaign = { SHELVES, BOXES };
})();
