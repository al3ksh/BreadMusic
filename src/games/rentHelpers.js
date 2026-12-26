// @ts-check
// Who can move in during /rent and what each of them does to a throw, and every line the landlord has.

/**
 * What a helper sees. `dice` is after everybody who touches the dice, `sum` is what those add up to.
 * @typedef {{ dice: number[], hand: number, sum: number, month: number, used: number, spare: number, first: boolean, last: boolean, stayed: number, crowd: number }} Throw
 * @typedef {{
 *   name: string, text: string,
 *   dice?: (dice: number[]) => number[],
 *   hand?: (hand: number) => number,
 *   points?: (seen: Throw) => number,
 *   plus?: (seen: Throw) => number,
 *   times?: (seen: Throw) => number,
 *   throws?: number, rerolls?: number, lastRerolls?: number, rent?: number, tin?: number,
 * }} Helper
 */

const NOTHING = 0;
const PAIR = 1;
const TWO_PAIRS = 2;
const THREE = 3;
const SHORT_STRAIGHT = 4;
const FULL_HOUSE = 5;
const STRAIGHT = 6;
const FOUR = 7;

/** What five dice can be, the weakest first, and what each multiplies the points by. */
const HANDS = [
  { name: 'Nothing', worth: 1 },
  { name: 'Pair', worth: 2 },
  { name: 'Two pairs', worth: 3 },
  { name: 'Three alike', worth: 4 },
  { name: 'Short straight', worth: 4 },
  { name: 'Full house', worth: 5 },
  { name: 'Straight', worth: 6 },
  { name: 'Four alike', worth: 7 },
  { name: 'Five alike', worth: 10 },
];

const count = (dice, number) => dice.filter((die) => die === number).length;
const different = (dice) => new Set(dice).size;
const when = (yes, amount, otherwise = 1) => (yes ? amount : otherwise);

/** @type {Record<string, Helper>} */
const HELPERS = {
  // Hands on the dice
  inlaw: { name: 'Brother-in-law', text: 'Every 1 counts as a 6. Do not ask.', dice: (dice) => dice.map((die) => (die === 1 ? 6 : die)) },
  nurse: { name: 'Night nurse', text: 'Every 2 counts as a 5. She has not slept since Tuesday.', dice: (dice) => dice.map((die) => (die === 2 ? 5 : die)) },
  magician: {
    name: 'Magician', text: 'Your lowest die becomes a copy of your highest. Nobody asked him to.',
    dice: (dice) => { const sorted = [...dice].sort((a, b) => a - b); return [...sorted.slice(1), sorted[sorted.length - 1]]; },
  },
  goose: { name: 'The goose', text: 'Eats your lowest die. The other four score ×2.', dice: (dice) => [...dice].sort((a, b) => a - b).slice(1), times: () => 2 },
  realtor: { name: 'Estate agent', text: 'A pair is listed as a full house. The cupboard is listed as a bedroom.', hand: (hand) => (hand === PAIR ? FULL_HOUSE : hand) },

  // More points
  child: { name: 'A toddler', text: 'Every 3 is worth 10 more. It is the only number he respects.', points: ({ dice }) => 10 * count(dice, 3) },
  boxer: { name: 'Retired boxer', text: 'Every 6 is worth 7 more. He no longer remembers why.', points: ({ dice }) => 7 * count(dice, 6) },
  meter: { name: 'Meter reader', text: 'Every even die is worth 5 more. He was let in once and never left.', points: ({ dice }) => 5 * dice.filter((die) => die % 2 === 0).length },
  piano: { name: 'Piano upstairs', text: '25 more points when no two dice are the same. She plays every key.', points: ({ dice }) => when(different(dice) === dice.length, 25, 0) },
  hoarder: { name: 'Hoarder', text: '5 more points for everybody who lives here. He counts the coats.', points: ({ crowd }) => 5 * crowd },
  surfer: { name: 'Couch surfer', text: '20 more points on the first throw of the month. Then he needs a lie down.', points: ({ first }) => when(first, 20, 0) },

  // More multiplier
  twins: { name: 'The twins', text: 'Pair, two pairs and full house: +3 to the multiplier.', plus: ({ hand }) => when([PAIR, TWO_PAIRS, FULL_HOUSE].includes(hand), 3, 0) },
  triplets: { name: 'The triplets', text: 'Three alike, full house and four alike: +4 to the multiplier.', plus: ({ hand }) => when([THREE, FULL_HOUSE, FOUR].includes(hand), 4, 0) },
  uncle: { name: 'Uncle with stories', text: '+1 to the multiplier for every month you have paid. He has told you about each of them.', plus: ({ month }) => month },
  intern: { name: 'Unpaid intern', text: '+2 to the multiplier. Always. Is told it looks good on paper.', plus: () => 2 },
  union: { name: 'Union rep', text: '+2 to the multiplier for every reroll you leave unused.', plus: ({ spare }) => 2 * spare },
  gym: { name: 'Gym guy', text: '+3 to the multiplier when you use up every reroll. He is watching your form.', plus: ({ spare }) => when(!spare, 3, 0) },
  coach: { name: 'Life coach', text: 'Nothing gets +9 to the multiplier. There are no bad throws, only invoices.', plus: ({ hand }) => when(hand === NOTHING, 9, 0) },
  drummer: { name: 'Drummer', text: '+2 to the multiplier for every 4. He cannot count any further.', plus: ({ dice }) => 2 * count(dice, 4) },
  ghost: { name: 'Previous tenant', text: '+3 to the multiplier for every 1. Died here in 1961 and still gets post.', plus: ({ dice }) => 3 * count(dice, 1) },

  // Times something
  books: { name: 'Accountant', text: '×2 when the dice add up to an even number.', times: ({ sum }) => when(sum % 2 === 0, 2) },
  oddjob: { name: 'Odd job man', text: '×2 when the dice add up to an odd number. The shelf is still on the floor.', times: ({ sum }) => when(sum % 2 === 1, 2) },
  ex: { name: 'Your ex', text: '×2 when there is no 6. You know what the 6 did.', times: ({ dice }) => when(!dice.includes(6), 2) },
  lazy: { name: 'Lazy roommate', text: '×3 when you do not reroll at all.', times: ({ used }) => when(!used, 3) },
  late: { name: 'Procrastinator', text: 'The last throw of the month counts ×2.', times: ({ last }) => when(last, 2) },
  early: { name: 'Early riser', text: 'The first throw of the month counts ×2. Up at five, and you will be told.', times: ({ first }) => when(first, 2) },
  bent: { name: 'Bent ruler', text: 'Straights score ×2.5, also the short ones.', times: ({ hand }) => when(hand === SHORT_STRAIGHT || hand === STRAIGHT, 2.5) },
  minimal: { name: 'Minimalist', text: '×2.5 when you show no more than two different numbers. He owns one fork.', times: ({ dice }) => when(different(dice) <= 2, 2.5) },
  dater: { name: 'Speed dater', text: '×2.5 when no two dice are the same. Has a type, and it is somebody else.', times: ({ dice }) => when(different(dice) === dice.length, 2.5) },
  psychic: { name: 'Fortune teller', text: '×2 when the dice add up to 20 or more. She did not see the bill coming.', times: ({ sum }) => when(sum >= 20, 2) },
  pessimist: { name: 'Pessimist', text: '×3 when the dice add up to 14 or less. He told you so.', times: ({ sum }) => when(sum <= 14, 3) },
  candles: { name: 'Man with candles', text: '×4 when there are exactly three 6s. Quiet. Very tidy. Hums.', times: ({ dice }) => when(count(dice, 6) === 3, 4) },
  lawyer: { name: 'Lawyer', text: '×1.5. Always. Reading this counted as a consultation.', times: () => 1.5 },
  plant: { name: 'House plant', text: '×1.2, and 0.3 more for every month it survives you.', times: ({ stayed }) => 1.2 + 0.3 * stayed },

  // Bends the month itself
  gran: { name: 'Grandma', text: 'One more reroll for every throw. You will hear about it.', rerolls: 1 },
  dog: { name: 'The dog', text: 'Three more rerolls on the last throw of the month. He just keeps bringing them back.', lastRerolls: 3 },
  van: { name: 'Cousin with a van', text: 'One more throw every month.', throws: 1 },
  tenant: { name: 'Old tenant', text: 'The rent is a fifth lower. He knows a law from 1974, and so does the landlord.', rent: 0.8 },
  subtenant: { name: 'Subtenant', text: 'Every month starts with a fifth of the rent in the tin. Sleeps in the bath.', tin: 0.2 },
};

/** Why it costs more this month. */
const RAISES = [
  'The lift now plays music.',
  'The landlord has bought a boat. The boat has needs.',
  'An advert called the building "vibrant". That was the fire.',
  'The mould is now listed as a feature.',
  'A cafe opened downstairs. It sells one kind of coffee and it has a plant.',
  'Somebody famous nearly lived across the street.',
  'The window has been reclassified as a view.',
  'You had hot water twice. That was the premium package.',
  'The landlord went to a seminar and came back with a word: "synergy".',
  'The stairs count as a gym now.',
  'Your neighbour died, and the average age makes the area "up and coming".',
  'The landlord is going through a divorce. So are you, financially.',
  'The bus stop has a roof. You will be paying for the roof.',
  'It was a mild winter. The landlord was counting on the heating.',
  'The building got an award. It was the only one that entered.',
  'There is a doorman now. He does not work here, he is just always there.',
  'The pigeons have been removed from the shared costs. They are now a separate cost.',
  'You asked for the tap to be fixed. The tap was fixed. This is the tap.',
  'The landlord has read that people pay more elsewhere.',
  'The wall between you and the neighbour is thinner, which makes your room bigger.',
  'The landlord\'s son wants to be a DJ.',
  'The basement flooded. You now live near the water.',
  'You were seen smiling on the stairs.',
  'A drone took a photo of the roof. The roof looked expensive.',
  'The landlord calls it an adjustment. He was adjusting a hot tub at the time.',
  'The smoke alarm works again. That is a smart home.',
  'You have a balcony. It was the kitchen until Thursday.',
  'The letterbox has been painted.',
  'Your contract has a page 14. Nobody has ever read page 14.',
  'The landlord feels that you two are friends now, and friends help each other.',
  'The flat below had a break-in. Demand is up.',
  'A tree was planted outside. You will be able to see it in forty years.',
  'The bins have been moved to where they cannot be smelled from the landlord\'s house.',
  'The ghost in 4B has moved out. That was the only thing keeping prices down.',
  'The building is a hundred years old. It is a birthday present, from you.',
  'Economists were asked about it. They shrugged, and one of them bought the third floor.',
  'The landlord has a new watch and keeps being late.',
  'Your floor no longer slopes. You are the one who slopes now.',
  'The doorbell has a camera. It has seen how you live.',
  'The landlord\'s horoscope mentioned money.',
  'They have put a rug in the hall. It is over something.',
  'You were sent a survey. You ticked "satisfied".',
];

/** The month that did not work out. */
const EVICTED = [
  'The landlord is keeping the deposit, and your toaster.',
  'Your room is already listed as a sunny studio. It has no window.',
  'The locks were changed while you were rolling.',
  'You may take the plant. It was dead before you came.',
  'The new tenant has asked whether the smell comes with it.',
  'You are standing in the street with a lamp. It is a nice lamp.',
  'The landlord said it was not personal. He had to read your name off a card.',
  'Everybody who lived with you has moved in with somebody who can roll.',
  'Your mother has been told. Not by you.',
  'The bailiff was very polite and is wearing your scarf.',
  'Your boxes are on the pavement. A man is already going through the one marked "private".',
  'You have moved into the car. You have never owned a car. There will be questions.',
  'The deposit went on "general sadness of the walls".',
  'Your key still fits. The door is what they replaced.',
  'You got a reference: "Was here."',
  'The neighbours signed a card. It says "finally" in eleven different pens.',
  'The bank called to say they had seen it coming, and that the call was two BREAD.',
  'Your old room is being rented to three students and a drum kit.',
  'You left through the window, for dignity. It was the fourth floor of the neighbour\'s bouncy castle.',
  'They have found a letter from the last tenant under the floor. It says "run".',
  'You are allowed to come back for the fridge magnets between two and two fifteen.',
  'The landlord has framed your last cheque. It is hanging next to the others.',
  'A friend has offered you a sofa. The friend is a goose, and it is not her sofa.',
  'You have been added to a group chat called "Former residents". It has 412 members.',
];

/** All six months. */
const SURVIVED = [
  'The landlord calls you family, and gives family the same letter he gives everybody.',
  'He came to throw you out and stayed for soup. He did not bring anything.',
  'You have now paid for the boat. You will never see the boat.',
  'Half a year. The flat has not improved, but you have stopped noticing.',
  'The landlord shook your hand and then counted his fingers. He respects you now.',
  'You could have bought a small house for this. You are advised not to work it out.',
  'The building has put up a plaque. It has your name on it, and the word "contributor".',
  'Everybody who lives with you cheered. It was one in the morning. There is a letter about it.',
  'You have been offered the flat next door as well. It has the other half of the bath.',
  'The landlord cried a little. He had already told his son about your room.',
];

module.exports = { HANDS, HELPERS, RAISES, EVICTED, SURVIVED };
