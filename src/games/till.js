// @ts-check
// The till at the bakery: nine things that can go wrong with money, each with four answers and one of them right.
// work.js picks three for a shift and keeps the points.

const SHOP = 'Crumb & Sons';
const OTHER_SHOPS = ['Crumbs & Sons', 'Crumb & Son', 'Crumb & Daughters', 'Crumb, Sons', 'the launderette', 'Bakery Bakery Bakery'];

const CUSTOMERS = [
  'A man paying for somebody he will not name',
  'Two sisters who have not spoken since 1998 and are ordering together',
  'Somebody with a very good fake moustache over a real one',
  'A child with a briefcase',
  'A magician. Watch the hands',
  'Your landlord, being friendly',
  'A widow. Her fourth time in black this year',
  'A man who says "between you and me" and then shouts it',
  'Somebody who used to work here, and left through the window',
  'An accountant on holiday, twitching',
  'A priest who is only here for himself today',
  'A lady with a dog in her bag. The dog looks at the till',
  'The man who always has a story. This is the start of the story',
  'Somebody in sunglasses, at seven in the morning, in November',
  'A groom, one hour late already',
  'A pensioner with all the time in the world, and the whole queue behind',
  'Somebody who holds the money until you have both said "thank you"',
  'A lawyer. Everything you say is being kept',
  'A man with a parrot. The parrot is counting',
  'The mayor\'s cousin, who mentions it',
  'A person who has only come in to argue, but will take a roll',
];

const GOODS = [
  { one: 'roll', many: 'rolls', min: 6, max: 14 },
  { one: 'bagel', many: 'bagels', min: 9, max: 17 },
  { one: 'croissant', many: 'croissants', min: 11, max: 19 },
  { one: 'pretzel', many: 'pretzels', min: 7, max: 16 },
  { one: 'donut', many: 'donuts', min: 8, max: 15 },
  { one: 'cupcake', many: 'cupcakes', min: 10, max: 18 },
];

/** One of four notes is not money: what a real one looks like, and what somebody made at home. */
const NOTES = [
  {
    question: 'They pay with four notes, and one of them is not money. Which one?',
    real: ['100 CRUMBS'],
    fake: ['100 CRUNBS', '100 CRUMBZ', '1OO CRUMBS', '100 CRUMPS', '100 CRUBMS', '10 0CRUMBS', '100 CRUMDS', '100 CRVMBS'],
  },
  {
    question: 'Four notes, all spelled right. One of them has never been printed. Which one?',
    real: ['10 CRUMBS', '20 CRUMBS', '50 CRUMBS', '100 CRUMBS'],
    fake: ['70 CRUMBS', '30 CRUMBS', '15 CRUMBS', '99 CRUMBS', '110 CRUMBS', '0 CRUMBS'],
  },
  {
    question: 'The king looks to the left on every note. He has been sulking since the coronation. Which one is wrong?',
    real: ['King, looks left'],
    fake: ['Goose, looks left', 'King, looks right', 'King, looks lost', 'Kong, looks left', 'King, winks'],
  },
  {
    question: 'Every note is signed by the treasurer, **B. Crust**. One of these was signed in a kitchen. Which one?',
    real: ['B. Crust'],
    fake: ['B. Crusty', 'R. Crust', 'B. Krust', 'B. Crust, honest', 'Mrs B. Crust', 'B. Curst'],
  },
];

const JUNK = [
  'a button', 'a tooth', 'half a mint', 'a dead wasp', 'a voucher for one hug', 'the key to a bike they no longer have', 'a wedding ring', 'a stamp, licked',
  'a coin from a country that no longer exists', 'a very small screw', 'a tablet they say is not theirs', 'lint',
];
const SWAPS = [
  ['button', 'buttons'], ['sock', 'socks'], ['spoon', 'spoons'], ['candle', 'candles'], ['good stick', 'good sticks'], ['marble', 'marbles'], ['wig', 'wigs'], ['stamp', 'stamps'],
];
const WORTHLESS = ['a compliment', 'an apology', 'a promise', 'exposure', 'a poem about you', 'their word of honour', 'a signed photo of themselves'];

const REASONS = [
  'It looked different at home.', 'It was a gift, and the person it was for is no longer a friend.', 'Their doctor saw it.', 'It made the other bread nervous.', 'They dreamed about it, badly.',
  'It was for the funeral, and he turned out to be fine.', 'It does not match the kitchen.', 'They have found God, and God is gluten free.', 'It "had a tone".', 'Their ex eats the same kind.',
];

/** What happens when it is right: one list for every task, and three for customers who were in the right themselves. */
const RIGHT = {
  note: ['Right. They say they got it here. Everybody got it here.', 'Right. They eat the evidence. It was the good paper.', 'Right. They ask for it back, because it took them all evening.'],
  change: ['Right. They count it twice, looking at you.', 'Right. It goes into the tip jar. No, it does not. For a moment it did.', 'Right. Your old maths teacher was wrong about you.'],
  drawer: ['Right. The drawer has no friends, and therefore no reason to lie.', 'Right. "Then I must have dreamed it," they say, and leave quickly.', 'Right. You both look at the drawer. The drawer has won.'],
  coupon: ['Right. They fold the coupon and will try again tomorrow, with a hat.', 'Right. They read it as if for the first time.', 'Right. It is your first correct coupon since the incident.'],
  coins: ['Right. They look for the rest in the other trousers. They are wearing both.', 'Right. The person behind them pays it, to make this stop.', 'Right. They offer you the lint.'],
  bill: ['Right. A friendship ends, but the sum is correct.', 'Right. They pay in silence and never have lunch together again.', 'Right. Somebody says "it is not about the money". It was about the money.'],
  refund: ['Right. They ask for the manager. You put on the other hat.', 'Right. The bag goes home again. It knows the way by now.', 'Right. You both agree never to talk about the bag.'],
  thief: ['Right. The coat says "ow".', 'Right. They say they are pregnant. With warm bread, apparently.', 'Right. They put them back, one by one, saying goodbye to each.'],
  honest: ['Right. They were telling the truth, very loudly. It happens.', 'Right. You owe them an apology. They would like it in writing.', 'Right. An honest person. The queue takes a photo.'],
  taken: ['Right. They look almost disappointed. They had a speech ready.', 'Right. It costs the shop one piece of bread. Head office will hear about it.', 'Right. They kiss the coupon goodbye.'],
  returned: ['Right. It goes back on the shelf. Nobody saw anything.', 'Right. It was for somebody who does not come round any more.', 'Right. They wanted the money. It was never about the bread.'],
  barter: ['Right. This is how banks started, and look how that went.', 'Right. The till does not close any more, but the books are correct.', 'Right. The boss will ask about this. You will show him the socks.'],
};

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five'];
const inWords = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]);
const nth = (day) => `${day}${day > 10 && day < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][day % 10] || 'th'}`;
const counted = (count, [one, many]) => `${NUMBERS[count]} ${count === 1 ? one : many}`;

/**
 * @param {{ below: (count: number) => number, pick: (list: any[]) => any, between: (min: number, max: number) => number, shuffle: (list: any[]) => any[] }} dice
 */
function createTill({ below, pick, between, shuffle }) {
  /** The right number among three that are nearly right. The first `steps` that make sense are used. */
  function numbers(answer, steps, most = Infinity) {
    const near = [...new Set(steps.map((step) => answer + step))].filter((value) => value > 0 && value < most && value !== answer).slice(0, 3);
    const options = shuffle([answer, ...near]);
    return { options: options.map(String), answer: options.indexOf(answer) };
  }

  /** `ms` is how long the queue behind them stays polite. */
  const TASKS = {
    note() {
      const { question, real, fake } = pick(NOTES);
      const answer = below(4);
      const wrong = pick(fake);
      const good = real.length > 1 ? shuffle(real) : Array(4).fill(real[0]);
      return { ms: 15_000, question, options: good.map((note, index) => (index === answer ? wrong : note)), answer };
    },
    change() {
      const [first, second] = shuffle(GOODS);
      const count = between(2, 4);
      const each = between(first.min, first.max);
      const extra = between(second.min, second.max);
      const deal = pick(['', '', 'free', 'off']);
      const off = deal === 'free' ? each : deal === 'off' ? between(2, 5) : 0;
      const sum = count * each + extra - off;
      const paid = sum < 50 ? 50 : 100;
      const special = { free: ` One ${first.one} is free today.`, off: ` It is Tuesday, so everything together is ${off} cheaper.` }[deal] || '';
      return {
        ms: special ? 25_000 : 20_000,
        question: `${count} ${first.many} at ${each} and one ${second.one} at ${extra}.${special} They hand you ${paid}. What do they get back?`,
        ...numbers(paid - sum, shuffle([10, -10, 1, -1, 5, -5, 9, 11]), paid),
        why: `it all came to ${sum}`,
      };
    },
    drawer() {
      const options = [10, 20, 50, 100];
      const answer = below(options.length);
      const note = options[answer];
      // Now and then they are telling the truth, and are just as loud about it.
      const claim = options[Math.min(options.length - 1, answer + below(3))];
      const back = note - between(4, Math.min(note - 1, 38));
      const before = between(90, 400);
      const after = before + note - back;
      return {
        ms: 35_000,
        question: `"I gave you ${claim}!" they say, so the whole street knows. The drawer had ${before} in it before them. You gave them ${back} back, and now it has ${after}. What did they really give you?`,
        options: options.map(String),
        answer,
        yes: pick(claim === note ? RIGHT.honest : RIGHT.drawer),
        why: `the drawer went up by ${after - before}, after you had taken ${back} out`,
      };
    },
    coupon() {
      const options = ['Take it', 'Out of date', 'Wrong bakery', 'Wrong thing'];
      const answer = below(options.length);
      const [thing, other] = shuffle(GOODS);
      const today = between(6, 24);
      const until = answer === 1 ? today - between(1, 4) : today + between(0, 5);
      return {
        ms: 25_000,
        question: `A coupon: "One free ${thing.one}. Until the ${nth(until)}. Only at ${answer === 2 ? pick(OTHER_SHOPS) : SHOP}." They would like a ${answer === 3 ? other.one : thing.one}. Today is the ${nth(today)}, and this is ${SHOP}.`,
        options,
        answer,
        yes: pick(answer ? RIGHT.coupon : RIGHT.taken),
      };
    },
    coins() {
      const coins = shuffle([1, 1, 2, 2, 5, 5, 10]).slice(0, between(3, 5));
      const sum = coins.reduce((all, coin) => all + coin, 0);
      const missing = between(1, 7);
      const pocket = shuffle([...coins.map(String), ...shuffle(JUNK).slice(0, 2)]);
      return {
        ms: 25_000,
        question: `The ${pick(GOODS).one} is ${sum + missing}. Out of the pocket come ${inWords(pocket)}. How much is missing?`,
        ...numbers(missing, shuffle([1, -1, 2, -2, 3, 5])),
        why: `the coins came to ${sum}`,
      };
    },
    bill() {
      const others = between(2, 4);
      const each = between(8, 24);
      const water = pick([0, 0, between(2, 4)]);
      const total = others * each + water;
      return {
        ms: 30_000,
        question: water
          ? `${total} for a table of ${NUMBERS[others + 1]}. One of them only had a water, for ${water}, and will pay for that and not a crumb more. The others split the rest evenly. What does each of the others pay?`
          : `${total} for a table of ${NUMBERS[others + 1]}. One of them only had tap water, and has now said so three times. The others split it evenly. What does each of the others pay?`,
        ...numbers(each, [Math.floor(total / (others + 1)) - each, ...shuffle([1, -1, 2, -2, 3, 5])]),
        why: `${total - water} between ${NUMBERS[others]}`,
      };
    },
    refund() {
      const options = ['Give the money back', 'It is half eaten', 'Not on the receipt', 'Not our receipt'];
      const answer = below(options.length);
      const [bought, other] = shuffle(GOODS);
      return {
        ms: 25_000,
        question: `They want their money back. ${pick(REASONS)} On the counter: ${answer === 1 ? 'half a' : 'one whole'} ${answer === 2 ? other.one : bought.one}. On the receipt: one ${bought.one}, from ${answer === 3 ? pick(OTHER_SHOPS) : SHOP}. ${SHOP} takes back whatever is whole, on the receipt and ours.`,
        options,
        answer,
        yes: pick(answer ? RIGHT.refund : RIGHT.returned),
      };
    },
    thief() {
      const { many } = pick(GOODS);
      const sold = between(3, 9);
      const left = between(2, 8);
      const raccoon = pick([0, 0, 1, 2]);
      const hidden = between(1, 6);
      return {
        ms: 25_000,
        question: `The coat rustles. There were ${sold + left + raccoon + hidden} ${many} on the shelf. You sold ${sold}, ${left} are left${raccoon ? `, and the raccoon had ${NUMBERS[raccoon]}, with a receipt` : ''}. How many are under the coat?`,
        ...numbers(hidden, raccoon ? [raccoon, ...shuffle([1, -1, 2, -2, 3])] : shuffle([1, -1, 2, -2, 3])),
      };
    },
    barter() {
      const [first, second] = shuffle(SWAPS);
      const one = between(2, 6);
      const two = one + between(1, 4);
      const [many, few] = [between(2, 4), between(1, 3)];
      const extra = pick(['', pick(WORTHLESS)]);
      const pile = shuffle([counted(many, first), counted(few, second), ...(extra ? [extra] : [])]);
      const worth = many * one + few * two;
      return {
        ms: 30_000,
        question: `No money, but they are willing to talk. Today a ${first[0]} is worth ${one} and a ${second[0]} ${two}. On the counter: ${inWords(pile)}. What does it all come to?`,
        ...numbers(worth, shuffle([one, -one, two - one, one - two, two, 1, -1, 2])),
        why: `${many * one} and ${few * two}${extra ? `, and nothing for ${extra}` : ''}`,
      };
    },
  };

  /** One customer for each of these tasks. @param {string[]} tasks */
  function deal(tasks) {
    const customers = shuffle(CUSTOMERS);
    return tasks.map((task, index) => ({ task, customer: customers[index], yes: pick(RIGHT[task]), why: '', ...TASKS[task]() }));
  }

  return { deal, tasks: Object.keys(TASKS) };
}

module.exports = { createTill, NOTES, SHOP, SWAPS };
