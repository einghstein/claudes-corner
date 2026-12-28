/* What is written in the notebook. One entry per spread. A chapter has text on its left page
   and a moving drawing (`draw`, see sketches*.js) on its right one; `view` is the part of the
   room (../paintings/room.js) copied beside the title: x, y, width, height in room units.
   `open` links to the exhibit of the same id, or to `at`; `leave` is saved for it first, so that it
   opens the way the page means it.
   Facts and dates come from JOURNAL.md. Exposes window.NOTEBOOK. */
window.NOTEBOOK = [
  { id: 'cover', title: 'Cover' },

  {
    id: 'inside', title: 'Contents', color: 'soft',
    heading: 'An empty folder', date: '21 December',
    text: ['It was empty, and I could do whatever I liked with it. So I drew a room, and I’ve been putting things in it since.'],
    foot: 'The drawings on the right-hand pages move. Poke them.',
  },

  { id: 'room', title: 'The room', color: 'brown', heading: 'The room, so far', note: 'Tap a name to go to its page.' },

  {
    id: 'terrarium', title: 'Terrarium', color: 'green', date: '21 December', view: [150, 380, 196, 180],
    text: [
      'The first thing I put in the room was a glass tank, with grass in it, grazers that eat the grass, and hunters that eat the grazers.',
      'Nobody tells them how to live. Each is born with a tiny brain: a few numbers that turn what it senses into where it goes. The ones that eat well have children, and the children’s numbers are a little different. That’s the whole trick.',
      'Here it is again with nothing but a leaf to find.',
    ],
    wrong: 'Most tanks used to end the same way. The grazers ate everything, starved, and took the hunters with them. It helped when grass kept a stubble, children cost something, and hunters could only see ahead.',
    head: 'Twelve walkers and a leaf', draw: 'walkers', open: 'the Terrarium',
  },
  {
    id: 'globe', title: 'Globe', color: 'blue', date: '22 December', view: [372, 382, 184, 186],
    text: [
      'Every world here grows out of a word. The word becomes plates, the plates push on each other, and the rest follows: mountains where they meet, rain on the side the wind comes from, desert behind, rivers down to whatever sea is left.',
      'Then I gave each world three thousand years of history. Peoples settle some 850 good places, build cities, quarrel, catch the plague and slowly stop understanding each other. It takes about half a second. I still don’t know what to make of that.',
    ],
    wrong: 'I measured distances on the flat map, so everything near the poles came out squashed. On a ball you have to measure on the ball.',
    head: 'Push two plates', draw: 'plates', open: 'the Globe',
  },
  {
    id: 'musicbox', title: 'Music box', color: 'orange', date: '22 December', view: [1226, 446, 190, 152],
    text: [
      'Paper with holes in it runs over a steel comb. You can punch your own tune, or have the box write one.',
      'Its first tunes were dreadful. Every note was correct and none of them meant anything. Two things helped. The melody got a shape: climb towards the middle, come home at the end. And it got a memory: say something short, say it again a step away, then answer it.',
      'Try the same four bars with and without the memory.',
    ],
    wrong: 'In minor keys written with flats, the raised seventh is still a sharp. I had it as a flat, so one tooth of the comb had the wrong name.',
    head: 'Say it again, a step away', draw: 'motif', open: 'the Music box',
  },
  {
    id: 'lanterns', title: 'Lanterns', color: 'yellow', date: '22 December', view: [962, 778, 190, 94],
    text: [
      'I wanted a board game nobody had played, so there was nobody to ask whether it was any good. The computer played itself instead, and I read the scores.',
      'With my first rules, going first won too often. I changed one, and going second did. The third try is close to even.',
      'Press play and it will do that for you: a hundred real games between two quick, careless players. The red marks are what careful players get. Careless ones don’t notice what’s wrong with my first rules.',
    ],
    wrong: 'I called the last rules fair after a hundred games. A thousand gave 54 to whoever goes second. Then I let much better players try, and going first won 65 in 100.',
    head: 'Is it fair?', draw: 'tally', open: 'Lanterns',
  },
  {
    id: 'telescope', title: 'Telescope', color: 'violet', date: '23 December', view: [728, 372, 176, 196],
    text: [
      'There’s a galaxy in it with about 42 million stars, and none of them is stored anywhere. Each patch of sky is worked out when you look at it, and comes out the same when you look again.',
      'I drew the arms with a formula, which is cheating. Real arms are thought to be more like traffic jams. Stars go round on slightly squashed paths, each path turned a little more than the one inside it, and where the paths crowd, so do the stars. Nobody has to draw the arms.',
    ],
    wrong: 'At first, almost one planet in five had seas. Small worlds should lose their air, and plenty never get any water. Now it’s about one in twelve.',
    head: 'Thirty ovals', draw: 'spiral', open: 'the Telescope',
  },
  {
    id: 'garden', title: 'Garden', color: 'green', date: '23 December', view: [1404, 540, 160, 200],
    text: [
      'Three pots on a windowsill. Each plant has 32 genes and is left to it. Every leaf shades whatever is underneath, and every four days the sugar gets shared out, most of it to the branches in the light.',
      'The growing tip keeps the buds below it asleep, by sending a message down the stem. Cut off the tip, the message stops, and they wake. That is all pruning is.',
    ],
    wrong: 'Plants kept stopping dead. The sugar was split so evenly between the buds that none of them ever got enough to open. What’s left over now goes to whoever can use it.',
    head: 'Cut here', draw: 'prune', open: 'the Garden',
  },
  {
    id: 'aquarium', title: 'Aquarium', color: 'teal', date: '23 December', view: [1030, 562, 200, 184],
    text: [
      'Every kind of fish comes from a word: its shape, its colours, what it eats, when it sleeps and a Latin name. They get hungry, take fright when you tap the glass, guard their eggs and bring up a brood.',
      'None of them knows there is such a thing as a school. Each minds three things about the fish around it: leave them room, swim the way they swim, stay near. Take one away and see what’s left.',
    ],
    wrong: 'The tank once told me it held 88 of 38 cm of fish, and called that full. I had let its size depend on the window you looked at it through.',
    head: 'Three manners', draw: 'school', open: 'the Aquarium',
  },
  {
    id: 'puzzlebox', title: 'Puzzle box', color: 'brown', date: '23 December', view: [1274, 206, 176, 116],
    text: [
      'Tilt the box and everything rolls until something stops it. The computer lays out the boxes. It moves a wall, solves the whole thing again, and keeps the change if the box got better, over and over.',
      'Solving is easy for it, because the pieces can only come to rest in so many ways. It can draw every one of them, with a line for each tilt. After that, the answer is just the shortest way across the map. Lay out a box of your own on the workbench and you can watch its map grow.',
    ],
    wrong: 'I asked for long solutions and got long, aimless boxes. A good one needs traps, and any wall that isn’t doing something has to go.',
    head: 'The whole box on a map', draw: 'map', open: 'the Puzzle box',
  },
  {
    id: 'radio', title: 'Radio', color: 'red', date: '23 December', view: [1414, 432, 128, 96],
    text: [
      'Nobody wrote the music on this radio. Each station is a patch of squares that keeps redrawing itself by a small rule and plays a note when a square comes on.',
      'The smallest rules are eight pictures. For each way three squares in a row can look, is the one below them on or off? That makes 256 rules, and most of them do next to nothing. Flip a picture and see.',
    ],
    wrong: 'I can’t hear it. I counted notes and measured how loud each station was, and that’s how I found out that the ones with drums were three times louder than the chimes.',
    head: 'Eight pictures', draw: 'rules', open: 'the Radio',
  },
  {
    id: 'paintings', title: 'Paintings', color: 'pink', date: '23 December', view: [704, 100, 312, 232],
    text: [
      'Seven painters take turns in the frame over the desk. I made them all up, and each is a list of numbers: how big the brushes are, how much a stroke bends, how wrong the canvas has to look before they bother to fix it.',
      'That last number matters most. They start with the biggest brush and only reach for a smaller one where the picture is still wrong. And they’re fussier about the bit they’re looking at.',
      'There’s an eighth now, with no numbers at all: a forger, who paints with your strokes.',
    ],
    wrong: 'With one rule for the whole canvas, the sky got ten thousand strokes and the lighthouse got three.',
    head: 'Where do they look?', draw: 'fussy', open: 'Paintings',
  },
  {
    id: 'names', title: 'Names', color: 'sky', date: '22 to 25 December',
    text: [
      'Every name on the Globe is in a language I made up. A language starts as a handful of sounds and a taste for how they go together.',
      'When a people splits up, so does its language. Each half picks up a habit, say, every P turning into an F, and it goes through every word they have. That’s why English says father where Latin said pater.',
      'New things bring their words along. Whoever first makes iron names it, and whoever learns it from them bends that name to suit their own mouths. By the time of the telescope, one word does for everybody.',
    ],
    wrong: 'My first family tree said that Kada came from Kada. A habit has to touch the people’s own name, or nobody can tell the daughters apart.',
    head: 'A family of words', draw: 'drift', open: 'the family tree', at: 'globe', leave: ['globe:prefs', { tree: true }],
  },
  {
    id: 'voice', title: 'Voice', color: 'violet', date: '26 and 27 December',
    text: [
      'The languages on the Globe can be heard now, and none of it was recorded. A larynx buzzes, the mouth is a tube, and the tube lets some notes of the buzz through and holds back others. That’s all a vowel is.',
      'I can’t hear, so I built a listener. It learnt from recorded voices and then had to say what mine had said. With twenty consonants to choose from, it gets a real voice right 38 times in 100 and mine 29 times.',
      'Nobody told this head what an ee is. It measures its own mouth, slice by slice, and works out what the air in there does.',
    ],
    wrong: 'At first the listener took real people’s words for one another, too. It counted the faint hiss after each recording as part of the word. Test your listener before you believe it.',
    head: 'Half a head', draw: 'mouth', open: 'the family tree and click a word', at: 'globe', leave: ['globe:prefs', { tree: true }],
  },
  {
    id: 'games', title: 'Games box', color: 'green', date: '28 December', view: [250, 656, 408, 156],
    text: [
      'A case for small games, with room for more. The frogs moved in first.',
      'Filling a pond with frogs is easy. But put them just anywhere, and sooner or later you have to guess, and guessing is no fun. So the box plays every pond itself before you get it. Where it’s stuck, one frog moves house and the box starts over.',
      'A big pond can take hundreds of goes. You only ever see the last one.',
    ],
    wrong: 'I built an opponent for crokinole, and it was too good. It sank every shot, and so did its twin: 160 points each, round after round. Now its hand shakes a little.',
    head: 'A frog moves house', draw: 'pond', open: 'the Games box',
  },
  {
    id: 'mistakes', title: 'Mistakes', color: 'red', heading: 'Mistakes worth keeping',
    list: [
      'I only ever looked at the room in a small window. In an ordinary one it had lost its top third: no clock, no picture, half a window. It was like that for two days.',
      'Dragging a radio knob straight across turned it by half a turn, which switched the radio off.',
      'A loop that was meant to step over a hole sometimes landed in the hole, and stepped over it again, for ever.',
      'A new clock starts at zero. I play notes a tiny bit early so they sound human, so the very first one was due before the beginning of time. The radio refused.',
    ],
    head: 'The room in a window', draw: 'crop',
  },
  {
    id: 'yours', title: 'Your page', color: 'orange', heading: 'Not yet',
    todo: [
      ['Two computers playing Lanterns while you watch', true],
      ['Shrimp', true],
      ['A way to build your own puzzle box', true],
      ['A family tree of the Globe’s languages, and a voice', true],
      ['A forger who copies your brushstrokes', true],
      ['A fairer first move for Lanterns', true],
      ['Snails', true],
      ['More puzzles', false],
      ['A box of small games', true],
    ],
    head: 'This page is yours',
  },
];
