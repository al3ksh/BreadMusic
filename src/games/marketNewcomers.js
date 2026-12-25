// @ts-check
// The sixth row of the market: a company that lives for one week. It opens on Monday at 06:00 UTC for 10 BREAD
// and learns its fate on Sunday at 18:00, together with the lottery. Everything here follows from the market's
// seed and the hour, so nothing has to be stored and a restart changes nothing.
const { draws, gaussian } = require('./marketDice');

const WEEK = 168;
const LIFE = 156;
// Hour zero of the epoch was a Thursday midnight, so the first Monday 06:00 came 102 hours later.
const FIRST_MONDAY = 4 * 24 + 6;
const START_PRICE = 10;

/**
 * chance times `times` adds up to exactly 1: on average nobody wins, which keeps this a gamble and not a salary.
 * `trail` is how strongly the week hints at the end.
 */
const ENDINGS = [
  { id: 'moon', chance: 0.05, times: 10, trail: 2.6 },
  { id: 'double', chance: 0.15, times: 2, trail: 1.3 },
  { id: 'flat', chance: 0.2, times: 1, trail: 0.8 },
  { id: 'bust', chance: 0.6, times: 0, trail: 0 },
];
// How much the whole week gives away. More makes the last hour dull, less makes the days before it dull.
const HINTS = 2;

/** @type {Array<{ name: string, blurb: string, moon: string, bust: string }>} */
const NEWCOMERS = [
  { name: 'Toast Pro+', blurb: 'Smart toaster. Toasting costs extra.', moon: 'Toast Pro+ sold to a phone company that thinks toast is a screen.', bust: 'Toast Pro+ servers go down. Nation eats bread, cold, in silence.' },
  { name: 'Bakery Air', blurb: 'Air from near a bakery. In a jar.', moon: 'Scientists confirm Bakery Air is mostly air. Investors go wild.', bust: 'Somebody opened the jars. That was the whole company.' },
  { name: 'Nap Dealer', blurb: 'Rents you a stranger\'s sofa by the minute.', moon: 'Parliament adopts Nap Dealer. Nobody notices a difference.', bust: 'Nap Dealer founder fell asleep during the rescue call.' },
  { name: 'Uncle AI', blurb: 'An AI with opinions about your car.', moon: 'Uncle AI passes every exam by saying it was harder in his day.', bust: 'Uncle AI has moved to the shed and will not say why.' },
  { name: 'Dry Water', blurb: 'Just add water.', moon: 'Dry Water sells out worldwide. The bottles were empty. Correctly.', bust: 'Customer reads the Dry Water label twice. It is over.' },
  { name: 'Left Socks', blurb: 'A sock subscription. Only left ones.', moon: 'Left Socks buys Right Socks. The world holds its breath.', bust: 'Left Socks finds out you can turn them around.' },
  { name: 'Meetly', blurb: 'Meetings about your meetings.', moon: 'Meetly becomes law in eleven countries. A call will follow.', bust: 'Meetly could have been an email. It has now been one.' },
  { name: 'Queue Guy', blurb: 'A man stands in line for you. One man.', moon: 'Queue Guy hires a second guy. Analysts call it doubling.', bust: 'Queue Guy got to the front, bought a sandwich and went home.' },
  { name: 'Goose Guard', blurb: 'Security that cannot be bribed or stopped.', moon: 'Goose Guard now protects three banks. The banks did not ask.', bust: 'Goose Guard is owned by the geese now. No further questions.' },
  { name: 'Damp Co.', blurb: 'Pre-used umbrellas, still wet.', moon: 'Rain forecast for all of next year. Damp Co. denies involvement.', bust: 'Sun comes out. Damp Co. dries up.' },
  { name: 'Sighly', blurb: 'A motivation app that sighs at you.', moon: 'Sighly downloaded a billion times, mostly by mothers.', bust: 'Sighly looked at its own numbers and sighed for good.' },
  { name: 'Lake Homes', blurb: 'Cheap land. Do not ask how deep.', moon: 'Drought reveals Lake Homes really did have homes.', bust: 'Lake Homes goes under. It was the business model, technically.' },
  { name: 'Potato Coin', blurb: 'A potato, but on a ledger.', moon: 'Potato Coin accepted as money by a man with a chip van.', bust: 'Potato Coin has sprouted. The founder has left with the butter.' },
  { name: 'Maybe Maps', blurb: 'Every route goes through a garden.', moon: 'Maybe Maps finds a shortcut to the moon. Several gardens involved.', bust: 'Maybe Maps staff cannot find the office. Neither can the bailiff.' },
  { name: 'Mild Sauce', blurb: 'Hot sauce for people who said no.', moon: 'Mild Sauce declared a national dish. Nobody felt anything.', bust: 'Mild Sauce found to contain a pepper. Riots, but gentle ones.' },
  { name: 'Fax Again', blurb: 'Paper jams are back, worldwide.', moon: 'Governments discover Fax Again was the plan all along.', bust: 'Fax Again sends its bankruptcy by fax. It jams.' },
  { name: 'Boo Kitchen', blurb: 'An actually haunted kitchen. Good ramen.', moon: 'Boo Kitchen earns a star. The inspector never came back out.', bust: 'Boo Kitchen exorcised by mistake. The chef was the ghost.' },
  { name: 'Clap Rental', blurb: 'Forty people who agree with you.', moon: 'Clap Rental booked for every speech until 2040. Applause.', bust: 'Clap Rental staff asked what they really think. Company closed.' },
  { name: 'Lift Pitch', blurb: 'A lift that pitches to you. No exit.', moon: 'Lift Pitch raises millions between two floors.', bust: 'Lift Pitch stuck in the basement. So is the money.' },
  { name: 'No Mondays', blurb: 'Removing Monday. Ready by Tuesday.', moon: 'No Mondays ships early. Tuesday is reported to be nervous.', bust: 'No Mondays misses the deadline, which was a Monday.' },
  { name: 'Pigeon Fly', blurb: 'Delivery, if the pigeon agrees.', moon: 'Pigeon Fly signs the pigeons. They wanted a dental plan.', bust: 'The pigeons unionised, then left with every parcel.' },
  { name: 'Moist Glow', blurb: 'Candles that smell of rain. Will not light.', moon: 'Moist Glow is the first candle approved for submarines.', bust: 'Moist Glow factory burns down, which nobody can explain.' },
  { name: 'Park Pics', blurb: 'Photos of empty parking spots.', moon: 'Park Pics hangs in a museum. The museum has no parking.', bust: 'Somebody parked in the photo. Park Pics has nothing left.' },
  { name: 'Ex Texts', blurb: 'Writes back to your ex. Do not let it.', moon: 'Ex Texts reunites thousands. Lawyers buy every share.', bust: 'Ex Texts got back together with its own ex. It is gone now.' },
];
// Shares no divisor with the length of the list, so every company gets its week before any comes back.
const STRIDE = 7;

const OPENED = [
  'New on the board: {name}. Nobody has checked anything.',
  '{name} opens at 10.00. The founder is wearing a headset.',
  '{name} joins the exchange. The office is a tent, but a nice one.',
];
const UP = [
  '{name} jumps after somebody said "platform" out loud.',
  '{name} founder seen in a second turtleneck. Shares climb.',
  'A cousin of a cousin says {name} is the next big thing.',
  '{name} adds a rocket to its logo. The market understands.',
  '{name} announces a partnership with a word nobody knows.',
];
const DOWN = [
  '{name} founder googles "what is profit". Shares slide.',
  '{name} office plant dies. Some see a sign.',
  'Reporter calls {name}. The phone rings inside a bin.',
  '{name} explains its business model. That was a mistake.',
  '{name} moves its headquarters to a slower van.',
];
const DOUBLE = ['{name} sold for twice the price to somebody who did not ask why.', '{name} pays out double. The founder looks surprised too.'];
const FLAT = ['{name} closes and hands everybody their money back. Suspicious.', '{name} ends exactly where it began, like most journeys.'];
const LOUD_MOVE = 0.25;

const pick = (list, number) => list[Math.floor(number * list.length)];
const weekOf = (hour) => Math.floor((hour - FIRST_MONDAY) / WEEK);
const opensAt = (week) => FIRST_MONDAY + week * WEEK;
const keyOf = (week) => `new:${week}`;
const weekOfKey = (key) => Number(String(key).slice('new:'.length));

function endingOf(seed, week) {
  let [left] = draws(seed, week, 'ending');
  return ENDINGS.find(({ chance }) => (left -= chance) < 0) ?? ENDINGS[ENDINGS.length - 1];
}

function companyOf(seed, week) {
  const start = Math.floor(draws(seed, 0, 'newcomers')[0] * NEWCOMERS.length);
  return NEWCOMERS[(start + week * STRIDE) % NEWCOMERS.length];
}

/** What a company paid for one share in the end. */
const finalPrice = (seed, week) => START_PRICE * endingOf(seed, week).times;

/**
 * The price is what an honest expert would pay who sees the hints so far and knows the four chances. That makes
 * it fair at every hour: whatever the chart looks like, buying, waiting and selling are all worth the same.
 */
function pathOf(seed, week, age) {
  const ending = endingOf(seed, week);
  const step = HINTS / LIFE;
  const prices = [START_PRICE];
  let seen = 0;
  for (let hour = 1; hour <= Math.min(age, LIFE - 1); hour += 1) {
    seen += ending.trail * step + Math.sqrt(step) * gaussian(draws(seed, opensAt(week) + hour, 'newcomer'));
    let total = 0;
    let worth = 0;
    for (const { chance, times, trail } of ENDINGS) {
      const weight = chance * Math.exp(trail * seen - (trail ** 2 * hour * step) / 2);
      total += weight;
      worth += weight * times;
    }
    prices.push(Math.max(0.01, Math.round((START_PRICE * worth * 100) / total) / 100));
  }
  for (let hour = LIFE; hour <= age; hour += 1) prices.push(START_PRICE * ending.times);
  return prices;
}

/** @param {number | string} seed @param {number} hour hours since the epoch */
function newcomerAt(seed, hour) {
  const week = weekOf(hour);
  const start = opensAt(week);
  const company = companyOf(seed, week);
  const history = pathOf(seed, week, hour - start);
  const done = hour - start >= LIFE;
  const ending = done ? endingOf(seed, week).id : null;
  const say = (text, at, move, loud = false) => ({ hour: at, id: keyOf(week), company: company.name, text: text.replace('{name}', company.name), move, loud });
  const news = [say(pick(OPENED, draws(seed, week, 'opened')[0]), start, 0)];
  for (let age = 1; age < Math.min(history.length, LIFE); age += 1) {
    const move = history[age] / history[age - 1] - 1;
    // Below a tenth of the first price everything is a big move and nobody cares any more.
    if (Math.abs(move) < LOUD_MOVE || Math.max(history[age], history[age - 1]) < START_PRICE / 10) continue;
    news.push(say(pick(move > 0 ? UP : DOWN, draws(seed, start + age, 'gossip')[0]), start + age, move));
  }
  if (ending) {
    const luck = draws(seed, week, 'closed')[0];
    const text = { moon: company.moon, bust: company.bust, double: pick(DOUBLE, luck), flat: pick(FLAT, luck) }[ending];
    news.push(say(text, start + LIFE, finalPrice(seed, week) - START_PRICE, true));
  }
  return { week, key: keyOf(week), name: company.name, blurb: company.blurb, history, price: history[history.length - 1], ending, closesHour: start + LIFE, nextHour: start + WEEK, news };
}

/** A company somebody still holds, if its week is over: its name, its end and what a share paid. */
function settledCompany(seed, hour, key) {
  const week = weekOfKey(key);
  if (!Number.isInteger(week) || hour < opensAt(week) + LIFE) return null;
  return { name: companyOf(seed, week).name, ending: endingOf(seed, week).id, price: finalPrice(seed, week) };
}

module.exports = { newcomerAt, settledCompany, opensAt, weekOf, weekOfKey, ENDINGS, LIFE, WEEK, NEWCOMERS, START_PRICE, TEXTS: { OPENED, UP, DOWN, DOUBLE, FLAT } };
