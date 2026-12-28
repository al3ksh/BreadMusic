// @ts-check
// Everything /heist can say: the places, the scenes, what people did, and what the paper makes of it.

const ROLES = {
  driver: { label: 'Driver', emoji: '🛞', does: 'gets the engine running, so the police block one way out less', when: 'Any time before you all run is fine.' },
  locksmith: { label: 'Locksmith', emoji: '🗝️', does: 'opens half of any lock with a hairpin', when: 'Use it when there is a lock in front of you.' },
  lookout: { label: 'Lookout', emoji: '🔭', does: 'knows where the guard or the police will be, and nobody else does', when: 'Use it when you hide, or when you all run.' },
  talker: { label: 'Talker', emoji: '💬', does: 'talks a big piece of the alarm down', when: 'Best when the alarm is high.' },
};

// `job` is how big a job it takes, `at` is how the place reads in the middle of a sentence, `loud` is where the alarm starts.
const TARGETS = [
  {
    job: 'big', name: 'The Bread Bank vault', at: 'the Bread Bank', loud: 12, rich: 1.1, bag: 'a bag of coins',
    intro: ['The vault is older than the bot and smells of rye.', 'Blueprints on the table. Somebody drew a croissant on them.'],
    caught: ['{name} leaned on the alarm to rest.', '{name} asked the guard for help with the dial.', '{name} stopped to count the money.'],
  },
  {
    job: 'quick', name: 'Crumbly & Sons, the rival bakery', at: 'Crumbly & Sons', loud: 6, rich: 1, bag: 'a tray out of the till',
    intro: ['Crumbly & Sons close at six. The Sons are another matter.', 'The night baker is humming. The crew hums along to blend in.'],
    caught: ['{name} stayed behind to eat a cinnamon bun.', '{name} was handed an apron and is now on the night shift.', '{name} left a review on the way through.'],
  },
  {
    job: 'quick', name: 'The old flour mill', at: 'the old flour mill', loud: 0, rich: 0.9, bag: 'a dusty sack',
    intro: ['An old mill, one sleepy miller, a strongbox under the stairs.', 'Easy job, they said. The mill creaks in agreement.'],
    caught: ['{name} sneezed like a cannon.', '{name} got a sleeve caught in the millstone.', '{name} left perfect floury footprints all the way home.'],
  },
  {
    job: 'proper', name: 'The night butter train', at: 'the night butter train', loud: 15, rich: 1.15, bag: 'a payroll bag',
    intro: ['The butter train passes at midnight and slows down on the hill.', 'Running along a train roof is harder than the films said.'],
    caught: ['{name} slipped on a warm crate and slid to the conductor.', '{name} got off at the next station by mistake.', '{name} bought a ticket with a very recognisable face.'],
  },
  {
    job: 'big', name: 'The Sourdough Museum', at: 'the Sourdough Museum', loud: 18, rich: 1.2, bag: 'something off a plinth',
    intro: ['The museum holds a starter from 1849 and a donation box from last week.', 'Every sensor blinks. The starter bubbles, disapprovingly.'],
    caught: ['{name} read every plaque.', '{name} fed the ancient starter and was still explaining why at sunrise.', '{name} posed as a statue next to the wrong exhibit.'],
  },
  {
    job: 'proper', name: 'The mayor\'s pantry', at: 'the mayor\'s pantry', loud: 15, rich: 1.15, bag: 'a jar of jam money',
    intro: ['The mayor hoards jam money behind the jam. Everybody knows.', 'A garden party upstairs, a locked pantry downstairs.'],
    caught: ['{name} was asked to give a toast and could not say no.', '{name} opened the wrong jar and stuck to the shelf.', '{name} was followed home by the dog, and the dog by the police.'],
  },
  {
    job: 'proper', name: 'A cruise ship made of gingerbread', at: 'the gingerbread cruise ship', loud: 10, rich: 1.1, bag: 'a chest from the captain\'s cabin',
    intro: ['It is a real ship. It is made of gingerbread. Nobody will explain how it floats.', 'The captain has invited everybody to dinner, which includes the crew.'],
    caught: ['{name} ate a load-bearing wall.', '{name} joined the conga line and could not find the way out of it.', '{name} is now the captain. It is a long story.'],
  },
  {
    job: 'quick', name: 'The lost property office', at: 'the lost property office', loud: 4, rich: 1, bag: 'somebody\'s suitcase',
    intro: ['Everything in there belongs to somebody. That somebody has given up.', 'One counter, one bell, and forty years of umbrellas.'],
    caught: ['{name} was handed in at the counter by an honest citizen.', '{name} stopped to try on a hat and was labelled.', '{name} found their own umbrella from 2009 and had to sit down.'],
  },
  {
    job: 'big', name: 'The Royal Mint, which makes mints', at: 'the Royal Mint', loud: 16, rich: 1.15, bag: 'a sack of the good ones',
    intro: ['It was meant to print money. Somebody misread the sign in 1602, and now it is too late to ask.', 'Every guard in there has extremely fresh breath. You will smell them coming.'],
    caught: ['{name} breathed in too deep and could not stop crying.', '{name} was heard crunching.', '{name} tried to pay the guard off, in mints, at the Mint.'],
  },
];

// What is really inside, found out on the way in. `worth` multiplies the money.
const VAULTS = [
  { weight: 25, worth: 0.7, whisper: 'Half empty. Somebody got there first.', texts: ['It is **half empty**. Somebody has been here before you, and they left a thank you note.', 'It is **mostly receipts**. The money has been moved to somewhere safe, which this was not.'] },
  { weight: 50, worth: 1, whisper: 'About what the blueprints say. A normal night.', texts: ['It is **about what the blueprints said**. For once somebody did their homework.', 'It is **a decent pile**. Nobody whistles, but everybody nods.'] },
  { weight: 20, worth: 1.6, whisper: 'Packed. Bring a bigger bag.', texts: ['It is **packed**. Payday is tomorrow, and it is all still here.', 'It is **far too much**. Somebody has not been paying their taxes, and tonight that is lovely.'] },
  { weight: 5, worth: 4, whisper: 'All of it. Every bit of money in town. Do not miss this one.', texts: ['Nobody says anything for a while. It is **all of it**. Every secret account in town is in this one room.', 'The torch goes on and everything shines back. **This is the one they make films about.**'] },
];

const HIDING = [
  { label: 'Under the desk', emoji: '🪑', at: 'under the desk' },
  { label: 'Behind the curtain', emoji: '🪟', at: 'behind the curtain' },
  { label: 'In a flour sack', emoji: '🌾', at: 'in a flour sack' },
  { label: 'Be a statue', emoji: '🗿', at: 'among the statues' },
  { label: 'In the laundry cart', emoji: '🧺', at: 'in the laundry cart' },
  { label: 'Inside the big clock', emoji: '🕰️', at: 'inside the big clock' },
];
const HIDE_INTROS = ['Keys in the lock. The guard is back early, and there is a sandwich involved.', 'Footsteps. Somebody whistles, badly, and it is getting closer.', 'The lights come on. They were not supposed to do that until Tuesday.'];

const TOGETHER = [
  { intro: 'The gate weighs as much as a cow. Everybody lifts, or nobody gets in.', label: 'Lift', emoji: '💪', fail: 'The gate comes down on somebody\'s toe. Everybody hears about the toe.', win: 'The gate goes up without a squeak.' },
  { intro: 'The guard dog only sleeps when it hears a choir. You are the choir.', label: 'Hum', emoji: '🎶', fail: 'That was not one song. That was several. The dog has notes.', win: 'The dog sighs, rolls over and dreams of ham.' },
  { intro: 'The floor has a pressure plate. It will not notice you if everybody jumps at once.', label: 'Jump', emoji: '🦘', fail: 'It sounds like a drum kit falling down the stairs.', win: 'One single thump. The building thinks it was the pipes.' },
];

const TEMPTATIONS = [
  { intro: 'In the middle of the room there is a big red button. The sign says **DO NOT PRESS**. The sign is underlined twice.', label: 'Press it', emoji: '🔴', did: 'pressed the big red button', headline: 'WHO PRESSED THE BUTTON?', thing: 'button' },
  { intro: 'A donut, on a velvet cushion, under a small lamp. The card reads **Exhibit A. Please.**', label: 'Eat it', emoji: '🍩', did: 'ate the donut on display', headline: 'EXHIBIT A EATEN', thing: 'donut' },
  { intro: 'The guard is asleep on a chair, right in the way. The nose is **right there**.', label: 'Boop the nose', emoji: '👃', did: 'booped the guard on the nose', headline: 'GUARD BOOPED ON DUTY', thing: 'nose' },
  { intro: 'A gong. As tall as you are. The mallet is hanging next to it, **on a very short string**.', label: 'Hit the gong', emoji: '🔔', did: 'hit the gong', headline: 'GONG HEARD THREE TOWNS OVER', thing: 'gong' },
  { intro: 'A phone rings in the dark. It is for the bank. **It is not for you.**', label: 'Answer it', emoji: '☎️', did: 'answered the phone', headline: 'THIEF TAKES MESSAGE', thing: 'phone' },
];

const ROUTES = [
  { label: 'The sewer', emoji: '🕳️', at: 'in the sewer' },
  { label: 'Over the roof', emoji: '🏠', at: 'on the roof' },
  { label: 'The front door', emoji: '🚪', at: 'at the front door, in an apron' },
  { label: 'By canoe', emoji: '🛶', at: 'in a canoe' },
  { label: 'The wedding next door', emoji: '💒', at: 'at the wedding next door, dancing' },
  { label: 'The bread van', emoji: '🚚', at: 'in the back of a bread van' },
  { label: 'Tandem bicycle', emoji: '🚲', at: 'on a tandem bicycle' },
  { label: 'The vents', emoji: '🌀', at: 'in the vents' },
];

const CODE = ['🥐', '🥨', '🥯', '🍞', '🧀', '🥖', '🍩', '🧇'];
const WIRES = [
  { label: 'Red', emoji: '🔴' }, { label: 'Blue', emoji: '🔵' }, { label: 'Green', emoji: '🟢' },
  { label: 'Yellow', emoji: '🟡' }, { label: 'Purple', emoji: '🟣' }, { label: 'White', emoji: '⚪' },
];

/** What people bring along from /crime, by the id of the mark there. */
const PETS = {
  raccoon: { emoji: '🦝', does: 'steals one extra bag for its owner' },
  goose: { emoji: '🪿', does: 'attacks the guard who catches its owner, once' },
  mayor: { emoji: '🐈', does: 'makes one phone call, so the police block one way out less' },
  duck: { emoji: '🦆', does: 'gets its owner out of the cell once, for a third of the loot' },
  robe: { emoji: '🥋', does: 'makes the guard think its owner is a statue' },
  lanyard: { emoji: '🪪', does: 'gets the crew in through the front door, so the alarm starts lower' },
};

const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/**
 * What happened, in words. `who` arrives as finished text, so the card can make it bold and the paper can leave it plain.
 * @type {Record<string, (event: any, who: string, plural: boolean) => string>}
 */
const EVENTS = {
  hidden: (event) => `The guard looks ${event.at}. Nobody. The guard blames the wind and goes back to the sandwich.`,
  found: (event, who) => `The guard looks ${event.at} and finds ${who}. The guard can only carry one, so everybody else is fine.`,
  gooseSaved: (event, who) => `The guard reaches for ${who}, and the goose reaches for the guard. The guard is not coming back.`,
  duckBail: (event, who) => `The guard has ${who} by the collar. The guard's phone rings. The guard says "yes, ma'am", lets go, and looks at the duck pond for a long time.`,
  statue: (event, who, plural) => `The guard looks ${event.at} and finds ${who}, in ${plural ? 'robes' : 'a robe'}, not moving. "Creepy statue," says the guard, and dusts it.`,
  badge: (event, who) => `${who} holds up a lanyard. The guard says "morning" and holds the door for everybody.`,
  catCall: () => 'The mayor has made one phone call. One police car leaves. She did not say a word, she just breathed.',
  together: (event) => event.win,
  apart: (event, who) => `${event.fail} (${who} missed it.)`,
  vault: (event) => event.text,
  opened: (event, who) => `${who} did the last bit, and the lock gives up with a polite ding.`,
  blown: () => 'Nobody got it open in time. The hole in the wall works too, but half the loot is confetti now.',
  touched: (event, who) => `${who} **${event.did}**. It was explained very clearly.`,
  resisted: (event) => `Nobody touched the ${event.thing}. Nobody has ever been this proud of anybody.`,
  raccoonBag: (event, who) => `The raccoon comes out of a vent with a bag of its own and hands it to ${who}. It does not say where it was.`,
  bags: (event, who, plural) => `${who} ${plural ? 'go' : 'goes'} back for more.`,
  left: (event, who, plural) => `${who} ${plural ? 'are' : 'is'} out and waiting by the door.`,
  police: () => '**The alarm is at 100%.** Blue lights in every window. Everybody out, now.',
  tipped: () => 'Somewhere a door that was shut is open. Funny. The alarm goes up on its own.',
  distracted: (event, who) => `From the cell, ${who} starts telling the guard about sourdough. The guard is losing the will to listen.`,
  talked: (event, who) => `${who} tells the alarm company it is a birthday party. They sing.`,
  engine: (event, who) => `${who} has the engine running.`,
  picked: (event, who) => `${who} has a hairpin and no doubts. Half the lock is done.`,
  caught: (event) => event.text,
  slipped: (event, who, plural) => `${who} ${plural ? 'run' : 'runs'} straight into the police ${event.at}, and ${plural ? 'keep' : 'keeps'} running. A head start helps.`,
  away: (event, who, plural) => `${who} ${plural ? 'are' : 'is'} away.`,
  nobody: () => 'Nobody made it out. The loot stays where it was.',
  rescued: (event, who) => `The crew came back with a cake. There was a file in the cake. ${who} walked out eating it.`,
  abandoned: (event, who) => `Nobody came back for ${who}. They will remember that.`,
  named: (event, who) => `The crew points at ${who}, and is **right**. The bank's money goes to the people who guessed it.`,
  framed: (event, who) => `The crew points at ${who}, who did **nothing**. It will be a quiet ride home.`,
  gotaway: (event, who) => `The bank had somebody inside. It was ${who}, and nobody noticed.`,
  clean: () => 'There was never a mole. You did all of this to yourselves.',
};

/** @param {any} event @param {(name: string) => string} [dress] */
function tell(event, dress = (name) => name) {
  const names = event.who || [];
  return EVENTS[event.what](event, list(names.map(dress)), names.length > 1);
}

/**
 * The front page: the loudest thing that happened makes the headline, the rest is the article.
 * @param {{ target: any, events: any[], members: any[], haul: number, usual?: number }} report what a quick job would have brought in decides whether it was a good night
 * @param {<T>(list: T[]) => T} pick
 */
function frontPage({ target, events, members, haul, usual = haul }, pick) {
  const found = (what) => events.find((event) => event.what === what);
  const caught = members.filter((member) => member.jailed);
  const free = members.filter((member) => !member.jailed);
  const first = (event) => (event?.who?.[0] || 'somebody').toUpperCase();
  const touched = found('touched');
  const options = [
    found('named') && [`THE MOLE WAS ${first(found('named'))}`, 'Crew works it out in the car, then has to share the car'],
    found('gotaway') && ['AN INSIDE JOB', `${found('gotaway').who[0]} thanks the crew for not asking`],
    found('gooseSaved') && ['GOOSE ASSAULTS GUARD', 'Goose declines to comment, comments anyway'],
    found('duckBail') && ['DUCK DENIES EVERYTHING', `${found('duckBail').who[0]} released after a call "from somebody wet"`],
    found('rescued') && ['JAILBREAK BY CAKE', `${list(found('rescued').who)} walked out through the kitchen, chewing`],
    touched && [touched.headline, `Police are looking for ${touched.who[0]}, who "just wanted to see"`],
    !free.length && ['EVERY SINGLE ONE CAUGHT', `Police call it "${pick(['the easiest night of our lives', 'embarrassing, honestly', 'a group booking'])}"`],
    found('statue') && ['MUSEUM PRAISES NEW STATUE', 'Nobody remembers buying it. It has since left'],
    found('blown') && ['NEW WINDOW FOR A WALL', 'Lock "was not even difficult", says locksmith'],
    !caught.length && usual >= members.length * 150 && ['CLEANED OUT TO THE LAST CRUMB', 'Witnesses describe the thieves as "very tired from carrying"'],
    !caught.length && ['THIEVES VANISH, SO DOES MONEY', `Not one arrest at ${target.at}. The guard was "having a sandwich"`],
    caught.length === 1 && [`${caught[0].name.toUpperCase()} TAKES THE FALL`, 'The rest of the crew "has never heard of them"'],
    ['HALF THE CREW, ALL OF THE BLAME', `${list(caught.map(({ name }) => name))} helping police, not very well`],
  ].filter(Boolean);
  const [headline, sub] = /** @type {string[]} */ (options[0]);
  const told = events.filter(({ what }) => !['away', 'left', 'bags', 'police'].includes(what)).map((event) => tell(event).replaceAll('**', ''));
  return {
    headline,
    sub,
    story: told,
    haul: free.length ? `${haul.toLocaleString('en-US')} BREAD missing` : 'Nothing missing. Not even close.',
    advert: pick(ADVERTS),
    weather: pick(WEATHER),
    price: pick(PRICES),
    footer: pick(FOOTERS),
    elsewhere: [...new Set([pick(ELSEWHERE), pick(ELSEWHERE), pick(ELSEWHERE)])],
  };
}

const ADVERTS = [
  'LOST: one raccoon. Answers to nothing. Do not feed. He has already eaten.',
  'FOR SALE: getaway cart, one careful owner, several careless ones.',
  'WANTED: night guard. Must dislike sandwiches.',
  'FREE to a good home: a gong. Please. Tonight.',
  'THE GEESE thank their members for a very loud year.',
  'FOR SALE: parachute. Used once, never opened, small stain.',
  'WANTED: food taster. Immediate start. The last one also had an immediate finish.',
  'LONE WOLF seeks other lone wolves for group activities. Bring a packed lunch.',
  'PSYCHIC FAIR cancelled due to unforeseen circumstances.',
  'FOR SALE: wedding dress, size 10. Worn once, by mistake.',
  'CHEAP FUNERALS. We bury the competition. Second one half price, no questions.',
  'MAN WITH VAN. Will move anything. Has moved some things already. Please stop calling.',
  'LIFE COACH, 23, lives with mum. Ask me how. Mum asks me every day.',
  'INVEST NOW in my cousin. He has a coin. He has no shoes, but he has a coin.',
  'FOR SALE: mirror. Nothing wrong with it. It is me.',
  'MISSING since Monday: my husband. Reward if he is not found.',
  'ALIBIS for every budget. I was with you the whole time.',
  'PODCAST HOST seeks guest, listener, or friend. Any one of the three.',
];
const WEATHER = [
  'Crumbs, clearing later', 'Overcast with a chance of butter', 'Dense fog, or the oven', 'Yes', 'Look up', 'Worse than your ex said',
  'Sunny, but not for you', 'Rain. The weatherman is not okay', 'Hot. It is not a compliment', 'Dark, mostly at night',
  'Rain until you step outside', 'Mild, with a chance of regret', 'Fog thick enough to avoid exes',
  'Sunny, but emotionally overcast', 'Cloudy with scattered apologies', 'Hail the size of bad decisions',
  'Dry until you hang out washing', 'Cold enough to forgive your coat', 'Thunder, then an awkward silence',
  'Clear skies, zero clarity', 'Frost on windscreens and hearts', 'Breezy. Hold onto your excuses',
  'Grey. Just grey all the way down', 'Snowflake seen. Trains cancelled', 'Partly sunny, fully suspicious',
  'Sleet: snow that gave up early', 'Overcast until the pub closes', 'Bright spells, brief like hope',
  'Lightning strikes your car only', 'Chilly, with gusts of gossip', 'Still air. Nobody is moving on',
  'High pressure, low expectations', 'Low cloud, lower morale today', 'Damp. Your salt will not pour',
  'Blizzard of unsolicited advice', 'Pollen count: personally hostile', 'Black ice. Act like it is fine',
  'Calm before a very dull storm', 'Spitting rain, holding a grudge', 'Unseasonably bitter, like Ian',
  'Visibility poor, excuses good', 'Cool breeze, colder shoulder', 'Tomorrow: same sky, older you',
];
// Small news under the article, when the job itself does not fill the column.
const ELSEWHERE = [
  'Local man wins argument in the shower. Opponent not present.',
  'Mayor opens new bridge. River to follow in spring.',
  'Town psychic arrested. "I did not see that coming," lies psychic.',
  'Witness protection thanks Gary Miller of 14 Elm Street for his courage.',
  'Survey: nine in ten people were bothered by the survey. The tenth is still missing.',
  'Discord moderator goes outside. Doctors hopeful.',
  'Hospital apologises for "Get Well Soon, Or Else" campaign.',
  'Man who peaked in school attends school reunion. Nobody else was told it was over.',
  'Company calls staff "a family", then sells the kids.',
  'Man finds himself after a year abroad. Is disappointed.',
  'Alpha male cries at penguin film. Blames the penguin.',
  'Police dog promoted over Sergeant Dave. Dave "happy for him".',
  'Last week we called Mr Hall a thief and a liar. We are sorry. He is not a liar.',
  'Escape room open for third week. Families asked to stop knocking.',
];
const PRICES = [
  'Price: one crumb', 'Price: your dignity', 'Price: stolen', 'Free, and worth it', 'Price: do not ask',
  'Price: one cold chip', 'Free if you lie', '50p or a deep sigh', 'Too much, honestly', 'Price: two bad jokes',
  'Free with low hopes', 'Cost: one favour', 'Price: eye contact', 'Pay in silence', '£1, or £2 if keen',
  'Free until Tuesday', 'Price: your alibi', 'Cost: mild regret', '80p if you fold it', 'Price: a white lie',
  'Half off, full guilt', '20p or a firm nod', 'Sold to your aunt', 'Free, no refunds', '£3, mostly for ink',
  'Price: one secret', '£1.50 and a prayer', '99p, rounded to £5', 'Pay on your way out', 'Free if stolen well',
  'Cost: one good pen', '5p, sorry about it', 'Price: one apology', 'Cost: quiet shame', 'Price: read it fast',
];
const FOOTERS = [
  'The bank asks anyone who saw anything to have seen less.',
  'The bank is fine. The bank is just going for a long walk.',
  'Police have a suspect. Police also have a feeling about you.',
  'The money was insured. The guard was not.',
  'If you know something, sell it to us before you tell the police.',
  'The guard has been offered counselling, and a different chair.',
];

module.exports = {
  ROLES, TARGETS, VAULTS, HIDING, HIDE_INTROS, TOGETHER, TEMPTATIONS, ROUTES, CODE, WIRES, PETS, EVENTS, ADVERTS, WEATHER, ELSEWHERE, PRICES, FOOTERS, list, tell, frontPage,
};
