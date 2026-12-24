// @ts-check
// The catalogue of the weekly auction, and what the auctioneer says when the hammer comes down.
// Winners keep the id, so a lot can be reworded at any time but never taken out.

/** @typedef {{ id: string, name: string, line: string, from: string, price: number }} Lot `from` is where it came from, `price` where it opens */

/** @type {Lot[]} */
const LOTS = [
  {
    id: 'treadmill', name: 'The left half of a treadmill', price: 450,
    line: 'Runs perfectly for one leg. The divorce was quick, the paperwork was not.',
    from: 'The right half lives in another city and is reportedly happier.',
  },
  {
    id: 'toaster', name: 'Haunted toaster', price: 900,
    line: 'It only knows one name, and it belongs to your ex. The toast comes out fine, which makes it harder to throw away.',
    from: 'Found plugged in, in a house without electricity.',
  },
  {
    id: 'argument', name: 'Screenshot of an argument you won', price: 700,
    line: 'Forty-one replies, two of them yours. The other side has since deleted the account, the app and the phone.',
    from: 'Hung above a toilet for six years, at eye level.',
  },
  {
    id: 'trophy', name: 'Participation trophy from a war', price: 1200,
    line: 'Both sides got one. The engraving says "Thanks for coming".',
    from: 'Dug up in a field, next to 400 identical ones.',
  },
  {
    id: 'air', name: 'Jar of air from 2009', price: 350,
    line: 'Collected the week before everybody bought a phone with a front camera. Do not open it, you will only want to go back.',
    from: 'Sealed by a man who said "trust me" and moved abroad.',
  },
  {
    id: 'anykey', name: 'The any key', price: 800,
    line: 'Every keyboard was supposed to have one. This is the only one that was ever made.',
    from: 'Recovered from a help desk where the phone is still ringing.',
  },
  {
    id: 'loading', name: 'Loading bar, stuck at 99%', price: 1100,
    line: 'It has been nearly done since the spring of 2004. Do not switch it off now, it is so close.',
    from: 'Inherited twice. The family will not talk about it.',
  },
  {
    id: 'door', name: 'A door that says PULL', price: 300,
    line: 'You are going to push it. Everybody pushes it. We have a chart.',
    from: 'From a psychology department, which denies everything.',
  },
  {
    id: 'duck', name: 'Rubber duck that heard everything', price: 950,
    line: 'Spent nine years on a programmer\'s desk, listening. It knows what the code was meant to do and it will not say.',
    from: 'The programmer keeps sheep now. The duck asked to stay behind.',
  },
  {
    id: 'chair', name: 'Gaming chair, barely left', price: 650,
    line: 'Fully adjustable, although nobody ever has. The dent in the seat is original and has tenant\'s rights.',
    from: 'The previous owner stood up once, in March.',
  },
  {
    id: 'cone', name: 'Traffic cone with a degree', price: 750,
    line: 'Students carried it into a lecture in 2011 and it stayed for the whole course. It graduated with honours. They did not.',
    from: 'Looking for work. So far only roadworks have written back.',
  },
  {
    id: 'sock', name: 'Widowed sock', price: 200,
    line: 'Its partner went into the wash on a Tuesday. The machine was questioned and released.',
    from: 'Kept in a drawer with the others. They meet on Thursdays.',
  },
  {
    id: 'router', name: 'Router that remembers', price: 1300,
    line: 'Excellent signal in every room. It knows what you looked up at three in the morning, and it blinks about it.',
    from: 'The last owner sold the house and left it running.',
  },
  {
    id: 'floppy', name: 'The original save icon', price: 850,
    line: 'It turns out this was a real object. It holds one third of a photograph and somebody\'s entire thesis.',
    from: 'The thesis was due in 1996. An extension has been requested.',
  },
  {
    id: 'plant', name: 'Houseplant, four owners down', price: 600,
    line: 'Needs water once a month and has been patient with all of them. The marks on the pot are its own work.',
    from: 'From the estate of the last owner, and of the one before.',
  },
  {
    id: 'pigeon', name: 'Pigeon, wind-up', price: 1000,
    line: 'Walks, nods, and faces the ministry car park. Wind it twice a day, or somebody comes round to do it for you.',
    from: 'Handed in by a man who says there are more.',
  },
  {
    id: 'goldfish', name: 'Goldfish in witness protection', price: 1400,
    line: 'Its name is Dave now. It has forgotten what it saw, several times, and is still the best witness they have.',
    from: 'Delivered at night by two men in wet suits.',
  },
  {
    id: 'genie', name: 'Magic lamp, wishes used up', price: 500,
    line: 'All three went on the same sandwich: he dropped it twice. The genie is still in there and is not taking calls.',
    from: 'From the home of a man who had one very good lunch.',
  },
  {
    id: 'crown', name: 'Crown of a very small kingdom', price: 1800,
    line: 'The kingdom was eleven square metres and fell over a parking dispute. The crown fits anybody who believes in it.',
    from: 'Sold by the last king, to pay for the parking.',
  },
  {
    id: 'gravestone', name: 'Gravestone that says BRB', price: 1500,
    line: 'Ordered by the deceased and paid for in advance. He has been away for some time now.',
    from: 'The cemetery let it go. It was making the others hopeful.',
  },
  {
    id: 'parcel', name: 'Parcel that keeps coming back', price: 550,
    line: 'It was left with a neighbour in 2016 and has since met every neighbour there is. Each time it returns slightly heavier.',
    from: 'Sender unknown. Signed for by "hedge".',
  },
  {
    id: 'snowglobe', name: 'Snow globe of a car park', price: 400,
    line: 'Shake it and it snows on level three, where somebody is still looking for their car.',
    from: 'The gift shop had one souvenir, and one customer.',
  },
  {
    id: 'mug', name: 'Mug for the second best boss', price: 450,
    line: 'Awarded every year to the same man, who keeps asking who came first. Dishwasher safe, unlike him.',
    from: 'Bought by his own team, after a recount.',
  },
  {
    id: 'crystal', name: 'Crystal ball, still buffering', price: 1250,
    line: 'Shows the future as soon as the future has loaded. So far it has correctly predicted last week.',
    from: 'The fortune teller was very surprised to have to sell it.',
  },
  {
    id: 'umbrella', name: 'Umbrella for dry weather', price: 350,
    line: 'Opens beautifully and gives you a clear view of the sky, in several places. Nobody has told it about rain.',
    from: 'Left on a bus by somebody who then ran.',
  },
  {
    id: 'rock', name: 'Emotional support rock', price: 300,
    line: 'Listens without interrupting and has never started a sentence with "at least". The eyes were added for your benefit.',
    from: 'Retired from an office of eighty people. It is tired.',
  },
  {
    id: 'cassette', name: 'Cassette with a side C', price: 950,
    line: 'Side A is love songs. Side B is the same songs, crying. Nobody who has heard side C makes playlists any more.',
    from: 'Found in a car that has no tape deck.',
  },
  {
    id: 'clock', name: 'Alarm clock that sleeps in', price: 500,
    line: 'It goes off when it feels ready, usually around eleven. It has cost four people their jobs and regrets one of them.',
    from: 'Passed from father to son, both late.',
  },
  {
    id: 'key', name: 'Skeleton key, with skeleton', price: 1350,
    line: 'Opens every door in a building that is no longer there. The skull grinds its teeth at night, which wears them down nicely.',
    from: 'It came with a locksmith. We are only selling the key.',
  },
  {
    id: 'stamp', name: 'The stamp that says NO', price: 1150,
    line: 'Thirty years at the planning office and never once used by mistake. It still twitches when somebody unrolls a drawing.',
    from: 'Stolen on its last day by a man with half a conservatory.',
  },
  {
    id: 'captcha', name: 'The captcha nobody passed', price: 1600,
    line: 'One pixel of that traffic light is in the next square. Whether it counts has ended friendships, and one airline.',
    from: 'The last man to try it now believes he is a robot.',
  },
  {
    id: 'terms', name: 'Terms and conditions, read once', price: 1700,
    line: 'The only copy in the world that a person has read to the end. He agreed, and nobody has seen him since.',
    from: 'Under clause 94, you already own this.',
  },
  {
    id: 'bomb', name: 'Bomb, probably decorative', price: 2000,
    line: 'It has been about to go off since 1911. Please bid quietly.',
    from: 'Three museums have returned it, at a run.',
  },
  {
    id: 'foilhat', name: 'Tinfoil hat, winter edition', price: 650,
    line: 'Keeps the signals out and the ears warm. The pompom is an aerial, but nobody tells the customers.',
    from: 'Knitted by an agency that does not exist.',
  },
  {
    id: 'fox', name: 'A fox, stuffed from memory', price: 1450,
    line: 'The taxidermist had never seen a fox, but one was once described to him over the phone. It is looking at you, and at the window.',
    from: 'Returned by eleven pubs, always by post.',
  },
  {
    id: 'baguette', name: 'Fossilised baguette', price: 1900,
    line: 'Sixty-five million years old, according to the man who found it under his car seat. Still crisp.',
    from: 'A museum has dated it to a Tuesday.',
  },
  {
    id: 'remote', name: 'Remote with one button', price: 1050,
    line: 'Nobody knows what it does. Whenever it is pressed, somebody far away says "huh" and looks at the ceiling.',
    from: 'Found behind a sofa that no one admits to owning.',
  },
  {
    id: 'ladder', name: 'The corporate ladder', price: 750,
    line: 'One rung, very worn. The others were let go in a restructuring, and thanked by email.',
    from: 'Donated by a head of department with two broken ankles.',
  },
  {
    id: 'microwave', name: 'Microwave with 7 seconds left', price: 600,
    line: 'Somebody took the soup out early and walked away. The seven seconds are still on the clock, and so is the grudge.',
    from: 'The suspect still works there. Everybody knows.',
  },
  {
    id: 'cat', name: 'Invisible cat', price: 1550,
    line: 'You are bidding on the whole cat, although only the collar shows up in pictures. It has already chosen somebody in this room.',
    from: 'The bowl is empty every morning. We have stopped asking.',
  },
];

const BY_ID = new Map(LOTS.map((lot) => [lot.id, lot]));

/** @param {unknown} id */
const lotOf = (id) => BY_ID.get(String(id)) || null;
/** The number on the sign. It is the place in the catalogue, so the picture of a lot is the same on every server. */
const numberOf = (id) => LOTS.findIndex((lot) => lot.id === id) + 1;

/** Said in the town channel when a lot is gone. {who}, {lot} and {price} are filled in. */
const SOLD = [
  'Sold. {lot} goes to {who} for {price}. No returns, no questions, no bag.',
  'Gone, to {who}, for {price}: {lot}. The room looked at its shoes.',
  '{who} paid {price} for {lot}. We counted it twice, out of concern.',
  'The hammer is down. {who} owns {lot} and is {price} lighter.',
  '{lot}, for {price}, to {who}. The family has been informed.',
  '{who} wins {lot} for {price}. Please collect it today, it has started to hum.',
  'For {price}, {lot} leaves with {who}. The storage room applauded.',
  '{who} would not stop, and it cost {price}. Congratulations on {lot}.',
];

module.exports = { LOTS, SOLD, lotOf, numberOf };
