/* Wishes — what the guests at the Dinner table say. The first part of a line is the wish, plain and exact; the second is
   why, or what they would like you to believe, and never says anything about chairs. say(p, i) gives { wish, why }.
   Exposes window.Wishes. */
(function () {
  'use strict';
  const C = window.Corner;
  // who can't stand whom, and says so: speaker, about
  const ABOUT = {
    'mouse cat': 'Those teeth.', 'fish cat': 'All that licking of lips.', 'duck cat': 'I counted my feathers afterwards.', 'cat mouse': 'I’d only play with my food.', 'cat fish': 'I couldn’t promise anything.', 'cat duck': 'I start chattering my teeth.',
    'duck fox': 'I’ve heard stories.', 'rabbit fox': 'My mother warned me.', 'mouse fox': 'That smile.', 'fox rabbit': 'I’ve promised to behave.', 'fox duck': 'I’ve promised to behave.', 'fox mouse': 'I’ve promised to behave.',
    'mouse owl': 'I know that look.', 'mole owl': 'I can feel those eyes.', 'frog owl': 'I know that look.', 'owl mouse': 'I’m off duty tonight.', 'owl mole': 'I’m off duty tonight.', 'owl frog': 'I’m off duty tonight.',
    'snail hedgehog': 'I’ve read what hedgehogs eat.', 'snail duck': 'I’ve read what ducks eat.', 'snail frog': 'That tongue.', 'frog duck': 'I’ve seen that beak close.', 'fish bear': 'Those paws.', 'bear fish': 'I’m on a diet.', 'hedgehog snail': 'I’m trying to give them up.', 'duck snail': 'I’m trying to give them up.', 'duck frog': 'We know each other from the pond.', 'frog snail': 'I’m trying to give them up.',
    'cat hedgehog': 'I sat down too quickly once.', 'bear hedgehog': 'I sat down too quickly once.',
  };
  const LINES = {
    by: [
      { cat: 'I like to watch the birds.', frog: 'In case it rains.', snail: 'I do like a wet pane.', fish: 'I want to see some weather.', owl: 'I’m expecting the moon.', fox: 'I like to see who’s coming.', hedgehog: 'I can smell the garden there.', rabbit: 'I think I left the gate open.', mouse: 'I’ve never seen out of one.', bear: 'I need air.', duck: 'I’m keeping an eye on the pond.', mole: 'I’m told there’s a view.' },
      { cat: 'I want to see the pendulum swing.', frog: 'I have to be in bed by ten.', snail: 'I set out on Tuesday. Am I late?', fish: 'I keep forgetting how long I’ve been here.', owl: 'I start work at midnight.', fox: 'I have an appointment at eleven.', hedgehog: 'The ticking calms me.', rabbit: 'I’m always late.', mouse: 'I ran up one once.', bear: 'Wake me when it’s spring.', duck: 'I’ll call out the quarters.', mole: 'There I can hear what time it is.' },
      { cat: 'I may want to go out. Or in.', frog: 'I may have to hop off early.', snail: 'I’ll need a head start.', fish: 'I was carried in and I’d like to be carried out.', owl: 'I’m flying at ten.', fox: 'I like to know the way out.', hedgehog: 'I leave before the dancing.', rabbit: 'I may have to run.', mouse: 'It’s the shortest way to the pantry.', bear: 'I nearly got stuck in it.', duck: 'My coat is still wet.', mole: 'I counted my steps.' },
      { cat: 'Obviously.', frog: 'My feet are never dry.', snail: 'My shell is freezing.', fish: 'My water’s a little cold.', owl: 'At my age.', fox: 'Somebody should mind the pans.', hedgehog: 'I may nod off after pudding.', rabbit: 'My ears are freezing.', mouse: 'My tail is freezing.', bear: 'I’m not quite awake yet.', duck: 'I’ve just been swimming.', mole: 'It’s chilly underground.' },
    ],
    notby: [
      { cat: 'The birds distract me.', frog: 'I’d want to go out and play.', snail: 'The sun dries me out.', fish: 'The sun gets into my bowl.', owl: 'Everybody outside waves.', fox: 'Somebody might look in.', hedgehog: 'There’s a draught.', rabbit: 'Somebody might look in.', mouse: 'Something might fly past.', bear: 'I’d fog it up.', duck: 'I’d spend the evening looking at myself.', mole: 'Far too bright.' },
      { cat: 'All that ticking.', frog: 'I start croaking in time.', snail: 'It only tells me I’m late.', fish: 'It makes rings in my water.', owl: 'Every hour, that noise.', fox: 'I’d keep checking.', hedgehog: 'I curl up when it strikes.', rabbit: 'I don’t want to know.', mouse: 'My cousin ran up one.', bear: 'It wakes me up.', duck: 'It keeps interrupting me.', mole: 'I can’t hear a word there.' },
      { cat: 'I’d keep going in and out.', frog: 'I get stepped on.', snail: 'I get stepped on.', fish: 'One bump and I’m on the floor.', owl: 'People hang their coats on me.', fox: 'I’ve been caught there before.', hedgehog: 'People hang their coats on me.', rabbit: 'There’s a draught.', mouse: 'I get stepped on.', bear: 'Nobody could get past me.', duck: 'There’s a draught.', mole: 'I get taken for the doormat.' },
      { cat: 'Too hot, even for me.', frog: 'I dry out.', snail: 'I dry out.', fish: 'I don’t want to be soup.', owl: 'The smoke gets in my eyes.', fox: 'My tail caught fire once.', hedgehog: 'I’d be asleep before the soup.', rabbit: 'I’ve seen the size of the pot.', mouse: 'Sparks.', bear: 'This is a very thick coat.', duck: 'I’ve seen the roasting tin.', mole: 'I bumped into it last time.' },
    ],
    near: { cat: ['Warm, and quiet.', 'I’ve chosen my lap for later.'], frog: ['Somebody has to laugh at my jokes.', 'We sing together.'], snail: ['No one will rush me.', 'I’ve been looking forward to it for weeks.'], fish: ['Somebody has to top up my water.', 'We understand each other without words.'], owl: ['At last, somebody who reads.', 'I have a few questions.'], fox: ['We have a plan to discuss.', 'It’s about a pie.'], hedgehog: ['No complaints about the prickles so far.', 'We’re both a bit shy.'], rabbit: ['I know who leaves the carrots.', 'We grew up under the same hedge.'], mouse: ['I feel safe there.', 'I was promised the crumbs.'], bear: ['I was promised half the pudding.', 'We’re old friends.'], duck: ['I’ve so much to tell.', 'I haven’t finished my story from last time.'], mole: ['Somebody has to read me the menu.', 'I know that voice.'] },
    away: { cat: ['We’re not speaking.', 'Somebody moved my cushion.'], frog: ['We fell out over a lily pad.', 'My jokes are wasted there.'], snail: ['I’d never get a word in.', 'All that fidgeting.'], fish: ['Somebody keeps tapping on my glass.', 'I’d rather not say why.'], owl: ['I’ve heard all the stories.', 'I came for a quiet evening.'], fox: ['We both know what happened to the pie.', 'No comment.'], hedgehog: ['I’m tired of the remarks about my hair.', 'I’d only prick somebody.'], rabbit: ['I’ve counted my carrots.', 'Last time my plate was empty before I sat down.'], mouse: ['I was taken for a crumb once.', 'Such elbows.'], bear: ['I’m told I snore. I do not.', 'My honey keeps disappearing.'], duck: ['Somebody laughed at my pearls.', 'We’ve run out of things to say.'], mole: ['Far too much perfume.', 'I was mistaken for a footstool.'] },
    across: { cat: 'I like to keep an eye on some people.', frog: 'We pull faces.', snail: 'Turning my head takes all evening.', fish: 'Everybody looks bigger through the bowl.', owl: 'For the conversation.', fox: 'I want to see that face when the pie comes.', hedgehog: 'We smile at each other.', rabbit: 'We have a bet on.', mouse: 'For once, I’d like to be seen.', bear: 'We throw each other the rolls.', duck: 'Somebody should admire my pearls.', mole: 'I’ve brought the strong glasses.' },
    notacross: { cat: 'I don’t like being stared at.', frog: 'I’d get the giggles.', snail: 'I’d have to look up all evening.', fish: 'I’d feel like the starter.', owl: 'That chewing.', fox: 'That look, as if I’d done something.', hedgehog: 'We’d both blush.', rabbit: 'I can’t eat when I’m stared at.', mouse: 'I can’t eat when I’m stared at.', bear: 'I’d only growl.', duck: 'I’d have to shout.', mole: 'I’d think it was a mirror.' },
    between: { cat: 'Two laps are better than one.', frog: 'I need an audience.', snail: 'I like to be looked after.', fish: 'I need two people to carry me.', owl: 'They need somebody to settle things.', fox: 'Somebody has to pass on the gossip.', hedgehog: 'They’re used to me.', rabbit: 'I like to be tucked in.', mouse: 'I like to be tucked in.', bear: 'Then I get two puddings.', duck: 'I can talk to two at once.', mole: 'I navigate by voices.' },
    gap: { cat: 'Near enough to stare.', frog: 'I can reach the bread from there.', snail: 'We wave.', fish: 'We blow bubbles.', owl: 'I can hear without having to answer.', fox: 'I can reach the plate from there.', hedgehog: 'The prickles, you know.', rabbit: 'We whisper.', mouse: 'We pass notes.', bear: 'I need room for my elbows.', duck: 'I have a loud voice.', mole: 'I’ve measured it.' },
    keep: ['Last time there was soup on the ceiling.', 'Trust me.', 'I’ve seen the looks they give each other.', 'It’s better for the furniture.', 'I’d like to eat in peace.', 'One of them owes the other money.'],
    match: ['They’ve both been asking.', 'They don’t know it yet, but they’re made for each other.', 'They can share a napkin.', 'I have a bet on it.', 'They arrived together, after all.'],
  };
  const AT = ['by the window', 'by the clock', 'by the door', 'by the stove'], cap = s => s[0].toUpperCase() + s.slice(1);

  function say(p, i) {
    const q = p.wishes[i], r = C.rng(`wish:${p.seed}:${i}`), a = p.who[q.a], b = q.b == null ? '' : p.who[q.b], c = q.c == null ? '' : p.who[q.c], B = 'the ' + b, D = 'the ' + c, hate = ABOUT[`${a} ${b}`], L = LINES;
    switch (q.t) {
      case 'by': return { wish: cap(AT[q.by]), why: L.by[q.by][a] };
      case 'notby': return { wish: 'Not ' + AT[q.by], why: L.notby[q.by][a] };
      case 'next': return { wish: 'Next to ' + B, why: r.pick(L.near[a]) };
      case 'apart': return { wish: 'Not next to ' + B, why: hate || r.pick(L.away[a]) };
      case 'across': return { wish: 'Opposite ' + B, why: L.across[a] };
      case 'notacross': return { wish: 'Not opposite ' + B, why: hate || L.notacross[a] };
      case 'gap': return { wish: `One chair between me and ${B}`, why: L.gap[a] };
      case 'far': return { wish: `At least two chairs between me and ${B}`, why: hate || r.pick(L.away[a]) };
      case 'between': return { wish: `Between ${B} and ${D}`, why: L.between[a] };
      case 'either': return { wish: `Next to ${B} or ${D}`, why: r.pick(['Either will do.', 'I don’t mind which.', r.pick(L.near[a])]) };
      case 'keep': return { wish: `Don’t put ${B} next to ${D}`, why: r.pick(L.keep) };
      case 'match': return { wish: `Put ${B} next to ${D}`, why: r.pick(L.match) };
    }
    return { wish: '', why: '' };
  }
  const NONE = { cat: 'I’ll sit anywhere. I’ll move later.', frog: 'I’ll sit anywhere. I’m only here for the soup.', snail: 'Anywhere. Just tell me early.', fish: 'Put me anywhere. Gently.', owl: 'Anywhere will do.', fox: 'Anywhere. Really. Don’t mind me.', hedgehog: 'I don’t mind where I sit.', rabbit: 'I don’t mind where I sit.', mouse: 'I don’t mind. I hardly take up any room.', bear: 'Anywhere the chair holds.', duck: 'Anywhere, I talk to everybody.', mole: 'Anywhere. I won’t see the difference.' };
  window.Wishes = { say, none: a => NONE[a], at: AT, cap };
})();
