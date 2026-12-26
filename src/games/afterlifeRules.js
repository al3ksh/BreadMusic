// @ts-check
// The rules at the afterlife desk. Three of them are in force at a time, one from each list, for everybody.
// `hits` are the things in a file a rule is about and `near` are the ones that only look like it. While a rule is
// not in force, both are ordinary facts about somebody, so a line in a file never gives away that it matters.

/**
 * `slot` is where in the file a fact stands. A `claim` is something said out loud that the pockets confirm or deny.
 * `tag` is the rule a fact falls under, and `also` a second one.
 * @typedef {{ slot: 'good' | 'bad', text: string, points: number, tag?: string, also?: string }} Deed
 * @typedef {{ slot: 'job', text: string, worn?: string, tag?: string, also?: string }} Job
 * @typedef {{ slot: 'death', how: [string, string], text: string, tag?: string, also?: string }} Death
 * @typedef {{ slot: 'pocket', had: string, text: string, tag?: string, also?: string }} Pocket
 * @typedef {{ slot: 'claim', says: string, had: string, text: string, tag?: string, also?: string }} Claim
 * @typedef {Deed | Job | Death | Pocket | Claim} Fact
 * @typedef {{ id: string, words: string, hits: Fact[], near: Fact[], to?: 'up' | 'down' | 'back', count?: { slot: 'good' | 'bad', share: number } }} Rule
 */

/** @returns {Deed} */
const good = (points, text) => ({ slot: 'good', text, points });
/** @returns {Deed} */
const bad = (points, text) => ({ slot: 'bad', text, points });
/** @returns {Job} */
const job = (text, worn) => ({ slot: 'job', text, ...(worn && { worn }) });
/** The two short lines go on the file in the picture. @param {string} one @param {string} two @param {string} text @returns {Death} */
const death = (one, two, text) => ({ slot: 'death', how: [one, two], text });
/** @returns {Pocket} */
const pocket = (had, text) => ({ slot: 'pocket', had, text });
/** @returns {Claim} */
const claim = (says, had, text) => ({ slot: 'claim', says, had, text });

/** @template {Fact} T @param {string} rule @param {T} fact @returns {T} */
const also = (rule, fact) => ({ ...fact, also: rule });

/** @param {'up' | 'down' | 'back'} to @returns {(id: string, words: string, hits: Fact[], near?: Fact[]) => Rule} */
const sends = (to) => (id, words, hits, near = []) => ({ id, to, words, hits: hits.map((fact) => ({ ...fact, tag: id })), near });
/** @param {'good' | 'bad'} slot @param {number} share @param {string} id @param {string} words @param {Fact[]} hits @param {Fact[]} near @returns {Rule} */
const counts = (slot, share, id, words, hits, near) => ({ id, count: { slot, share }, words, hits: hits.map((fact) => ({ ...fact, tag: id })), near });

const down = sends('down');
const up = sends('up');
const back = sends('back');

/** @type {Rule[]} */
const DOWN = [
  down('clapped', 'Anybody who clapped when the plane landed.', [
    bad(12, 'Clapped when the plane landed.'),
    bad(35, 'Clapped when the plane landed. Started it.'),
    bad(8, 'Clapped when the plane landed, then stood up at once and waited there for twenty minutes.'),
    pocket('pass', 'A boarding pass. On the back, in pen: "Lovely landing. Clapped."'),
  ], [
    bad(9, 'Clapped when the plane was cancelled.'),
    good(14, 'Sat still when the plane landed, like an adult.'),
  ]),
  down('family', 'Anybody who told their staff "we are a family here".', [
    bad(60, 'Told the staff "we are a family here". Then sold two of them.'),
    bad(45, 'Told the staff "we are a family here", in the email about the bonuses. There were no bonuses.'),
    pocket('mug', 'A mug from the office. It says WE ARE A FAMILY HERE. It was a gift to the staff, out of their wages.'),
  ], [
    good(20, 'Told the staff they were not a family, and could go home at five.'),
    bad(25, 'Told the family they were a team, and held a review at Christmas dinner.'),
  ]),
  down('landlord', 'Landlords. No exceptions. They never made any either.', [
    job('Landlord, eleven flats', 'tophat'),
    job('Landlord of one cupboard, advertised as a studio', 'moustache'),
    pocket('key', 'Nineteen keys, eighteen of them to other people\'s homes. A note: "Pop in whenever."'),
    bad(70, 'Rented out a balcony as a bedroom with a view. Kept the deposit for the weather.'),
  ], [
    job('Tenant, fourteen years, still waiting for the boiler'),
    job('Lighthouse keeper', 'cap'),
  ]),
  down('filmed', 'Anybody who filmed it instead of helping.', [
    bad(65, 'Filmed a man looking for his glasses for nine minutes. Was standing on them.'),
    bad(80, 'Filmed the house on fire. Asked the family to come out again, slower.'),
    pocket('phone', 'A phone with one video on it. "Grandpa stuck in the deckchair, part 7."'),
    bad(55, 'Filmed a stranger drowning in paperwork, and then one drowning.'),
  ], [
    good(60, 'Put the phone down and helped. Nobody will ever know.'),
    bad(30, 'Filmed a whole concert. Nobody was hurt, and nobody has watched it.'),
  ]),
  down('course', 'Anybody who sold a course on getting rich.', [
    job('Sold a course on getting rich', 'sunglasses'),
    bad(75, 'Sold a course on getting rich. Lesson one was selling the course.'),
    bad(68, 'Sold a course on getting rich to their own mother. She got the early bird price.'),
    pocket('book', 'A book: "Wake Up At Four And Get Rich", signed by the author. The author is standing in front of you.'),
  ], [
    bad(20, 'Bought eleven courses on getting rich.'),
    good(15, 'Taught an evening course in pottery. Nobody got rich.'),
  ]),
  down('proposed', 'Anybody who proposed at somebody else\'s wedding.', [
    bad(50, 'Proposed at somebody else\'s wedding, during the vows.'),
    bad(58, 'Proposed at a sister\'s wedding. To the photographer.'),
    pocket('ring', 'A ring, and a photo of the proposal. In the background a bride is holding a knife. It is for the cake, so far.'),
  ], [
    good(25, 'Was asked to propose at somebody else\'s wedding, and sat down again.'),
    bad(22, 'Proposed at a football match, on the big screen. The camera was on the wrong couple.'),
  ]),
  down('hospice', 'Anybody who left a one star review for a hospital, a hospice or a funeral.', [
    bad(48, 'Gave a hospice one star. "Quiet. Everybody left early."'),
    bad(44, 'Gave a funeral one star. "Nobody asked the guest of honour anything."'),
    pocket('phone', 'A phone with a draft open: "Hospital. One star. Woke up in it."'),
  ], [
    bad(12, 'Gave a mountain two stars. "Steep."'),
    good(18, 'Gave the hospital five stars from the stretcher.'),
  ]),
  down('knowme', 'Anybody who asks if you know who they are. We do. It is on the file.', [
    claim('Do you know who I am?', 'pass', 'A card that says VIP. It is from a trampoline park.'),
    claim('Do you have any idea who you are talking to?', 'badge', 'A name badge. "Hello, my name is", and then nothing.'),
    bad(38, 'Asked a waiter "do you know who I am?". The waiter did not. A supervisor was fetched, and did not either.'),
  ], [
    claim('Do I know you from somewhere?', 'photo', 'A school photo. You are not in it.'),
  ]),
  down('lied', 'Anybody who lies to this desk. Even nicely.', [
    claim('I have never stolen anything in my life.', 'towel', 'Four hotel towels, from four hotels.'),
    claim('I do not drink.', 'bottle', 'A bottle. It is shaped like binoculars.'),
    claim('I was always faithful.', 'ring', 'Two wedding rings, with two different dates in the same summer.'),
    claim('I do not own a cat.', 'cat', 'A cat. It answers to its name, and so does the owner.'),
    claim('I travelled light. Nothing on me.', 'spoon', 'Forty-one teaspoons, all from one canteen.'),
    claim('I have read the whole contract.', 'letter', 'The contract, still sealed. A coffee ring on the envelope.'),
  ], [
    claim('I have never missed a train.', 'pass', 'Every ticket since 1984, stamped and in order. It is true, and it is a bit much.'),
    claim('I always give things back.', 'book', 'A receipt from the library. All returned, early, with an apology for the crumbs.'),
    claim('I have nothing to hide.', 'sock', 'A sock. There is nothing in it.'),
    claim('I was a good neighbour.', 'letter', 'A card signed by the whole building. Even number 12, and he does not sign things.'),
  ]),
  down('murder', 'Murderers. Unless it was the neighbour with the drill.', [
    bad(90, 'Murdered a colleague, quietly, out of respect for the open-plan office.'),
    bad(95, 'Murdered an uncle for the inheritance. It was a boat, and it needed work.'),
    pocket('knife', 'A knife, a train ticket and a list of names. All but one are crossed out, and it says "Me? No."'),
  ], [
    bad(85, 'Murdered the neighbour with the drill.'),
    bad(24, 'Murdered "My Way" at karaoke, every Thursday.'),
  ]),
  down('replyall', 'Anybody who ever replied to all.', [
    bad(33, 'Replied to all 4,000 people: "Please take me off this list."'),
    bad(41, 'Replied to all. It was about Karen, and Karen is part of all.'),
    pocket('phone', 'A phone showing the last thing sent: "Thanks!", to 1,200 people.'),
  ], [
    good(22, 'Had "reply to all" removed from an entire ministry.'),
  ]),
  down('lobster', 'Anybody who had the lobster and said "let\'s just split it evenly".', [
    bad(42, 'Had the lobster, said "let\'s just split it evenly", and went to look for a coat.'),
    bad(36, 'Split the bill evenly with somebody who had a side salad. Had the lobster. Took the salad home too.'),
    pocket('receipt', 'A receipt for six. One lobster, five waters, divided by six. A small heart next to the total.'),
  ], [
    good(26, 'Had the water and paid for the lobster. Never mentioned it.'),
    bad(11, 'Kept a lobster as a pet, and then did not.'),
  ]),
  down('goose', 'Anybody who says they won an argument with a goose. We asked the goose.', [
    good(16, 'Won an argument with a goose, by their own account.'),
    claim('I once won an argument with a goose.', 'photo', 'A photo of the argument. The goose is not losing.'),
    death('Second round', 'with a goose', 'Had won an argument with a goose on Monday. On Tuesday the goose brought a friend.'),
  ], [
    good(12, 'Lost an argument with a goose, and said so.'),
    bad(15, 'Lost an argument with a swan and blamed a goose.'),
  ]),
  down('roll', 'Anybody who left one sheet on the roll and walked away.', [
    bad(28, 'Left one sheet on the roll and walked away. Whistling.'),
    bad(31, 'Left one sheet on the roll, in a house with six people and one bathroom, in the year of the stomach flu.'),
    pocket('paper', 'A cardboard tube with one sheet on it. Taken along, as if that made it better.'),
  ], [
    good(19, 'Changed the roll, every time, for thirty years. The family thinks it grows back.'),
  ]),
  down('watchthis', 'Anybody whose last words were "watch this".', [
    death('Last words:', 'watch this', 'Said "watch this" and did a handstand on a wall. Everybody watched. It was a high wall.'),
    death('Trampoline,', 'watch this', 'A trampoline, a lit barbecue and the words "watch this".'),
    death('Jet ski into', 'a wedding', 'Last words: "watch this". The wedding party did, there was nothing else to do.'),
  ], [
    death('Last words:', 'mind the step', 'Last words: "mind the step". It was good advice, and it was for somebody else.'),
    death('Watching', 'somebody else', 'Hit by the person who had just said "watch this".'),
  ]),
  down('speaker', 'Anybody who played music out loud on the train. The whole carriage signed.', [
    bad(39, 'Played music out loud on the train. One song. Four hours.'),
    bad(34, 'Played music out loud on the night train, to share it.'),
    pocket('speaker', 'A small speaker, still warm, and a train ticket.'),
  ], [
    bad(13, 'Hummed on the train. Quietly, but the same four notes.'),
    good(17, 'Played the violin on a train that was stuck for nine hours. Stopped when asked.'),
  ]),
  down('fish', 'Anybody who microwaved fish at the office. Downstairs has asked for them by name.', [
    bad(37, 'Microwaved fish at the office. Said it was not them. Smelled of it.'),
    bad(43, 'Microwaved fish at the office on the day of the redundancies.'),
    pocket('letter', 'A written warning: "Re: the microwave, the mackerel, and your attitude."'),
  ], [
    good(21, 'Owned a mackerel and an office microwave, and never introduced them.'),
  ]),
];

/** @type {Rule[]} */
const UP = [
  up('service', 'Anybody who did five years or more in customer service. They have been down there already.', [
    job('Call centre, eleven years', 'headset'),
    job('Complaints desk at an airline, six years', 'headset'),
    job('Customer service, nineteen years. Still smiling, cannot stop', 'headset'),
  ], [
    job('Customer service, two weeks', 'headset'),
    job('Customer. Full time'),
  ]),
  up('onhold', 'Anybody who died on hold. Their call was important to us.', [
    death('On hold with', 'the bank', 'On hold with the bank for three hours. The last thing they heard was a pan flute.'),
    death('Was next', 'in line', 'Died on hold. A voice had just said "you are number one in the queue".'),
    death('On hold with', 'the doctor', 'On hold with the emergency line. It thanked them for their patience.'),
  ], [
    death('Hung up on', 'by the bank', 'The bank hung up. The heart followed.'),
  ]),
  up('dog', 'Dogs. Do not open the file. We know about the sofa.', [
    job('Dog'),
    job('Good dog'),
    job('Dog, retired police. Will not talk about it', 'cap'),
  ], [
    job('Hot dog seller', 'cap'),
    job('Dog walker. Was mostly walked'),
  ]),
  up('moved', 'Anybody who helped a friend move. Fourth floor, no lift.', [
    good(30, 'Helped a friend move. Fourth floor, no lift, one piano.'),
    good(28, 'Helped the same friend move three times. The friend owns a stone collection.'),
    pocket('key', 'Keys to a rented van, a back brace and a voucher for "one pizza, for helping me move".'),
  ], [
    good(11, 'Said "let me know if you need help moving". Was let know. Did not answer.'),
    bad(16, 'Moved, and told eleven friends it was a party.'),
  ]),
  up('bus', 'Anybody who was hit by the same bus twice. That is commitment.', [
    death('The same bus,', 'twice', 'Hit by the 42. Got up, waved, and was hit by the 42.'),
    death('Bus. Then it', 'reversed', 'Hit by a bus. The driver was very sorry and backed up to check.'),
  ], [
    death('Two buses at', 'once', 'Waited an hour for a bus. Then two came.'),
    death('A bus. The', 'wrong one', 'Ran into the road for the bus. It was not even the right bus.'),
  ]),
  up('right', 'Anybody who died being right. It is all they have.', [
    death('Had right', 'of way', 'Had the right of way. The truck did not know that. It says so on the gravestone.'),
    death('Said the ice', 'was thin', 'Said the ice was too thin and walked out to prove it. Was right.'),
    death('Allergic,', 'as they said', 'Told the waiter three times that there were nuts in it. There were nuts in it.'),
  ], [
    death('Said the ice', 'was fine', 'Said the ice was fine. It was not that kind of day.'),
  ]),
  up('kitchen', 'Anybody who cleaned the shared microwave without telling anybody.', [
    good(24, 'Cleaned the shared microwave at work. Told nobody. Scrubbed something that had a face.'),
    good(27, 'Cleaned the shared microwave at night, like a burglar, for six years.'),
    pocket('sponge', 'A sponge, and a photo of a microwave from before. Nobody else has ever been shown it.'),
  ], [
    good(13, 'Cleaned the shared microwave and sent an email about it. Then a reminder.'),
    bad(18, 'Put a note on the shared microwave. "Your mother does not work here." Their mother did.'),
  ]),
  up('teens', 'Anybody who raised two teenagers or more. Time served.', [
    good(38, 'Raised three teenagers. Two of them speak to them.'),
    good(34, 'Raised twin teenagers in a flat with thin walls and one bathroom.'),
    pocket('photo', 'A photo of four teenagers. None of them is looking at the camera. On the back: "Mine."'),
  ], [
    good(23, 'Raised one teenager. It was a calm one.'),
    bad(21, 'Was a teenager until the age of thirty-eight.'),
  ]),
  up('christmas', 'Anybody who worked the night shift at Christmas. So did we. We saw you.', [
    also('december', good(32, 'Worked the night shift at Christmas, so somebody with children did not have to.')),
    also('december', good(29, 'Worked the night shift at Christmas in a hospital, in a hat with a bell on it. Took the hat off when it mattered.')),
    pocket('badge', 'A badge from a petrol station and a photo of the shift plan. "24 Dec, 22:00 to 06:00", eleven years in a row.'),
  ], [
    bad(19, 'Gave somebody else the night shift at Christmas, and sent them a photo of the goose.'),
  ]),
  up('spinach', 'Anybody who told a friend about the spinach. At once, not at the end of the evening.', [
    good(18, 'Told a friend about the spinach in their teeth. At once.'),
    good(21, 'Told a bride about the spinach in her teeth, by walking up the aisle.'),
    good(20, 'Told the boss about the spinach, in front of everybody, because there was no time.'),
  ], [
    bad(14, 'Told a friend about the spinach. At the end of the evening.'),
    bad(17, 'Saw the spinach and took a group photo.'),
  ]),
  up('queued', 'Anybody who died standing in a queue. They have waited enough.', [
    death('In a queue,', 'two from front', 'Died in the queue at the post office, two from the front. Nobody took the place for an hour.'),
    death('In a queue', 'for a queue', 'Died in a queue. It turned out to be the queue for the ticket to the queue.'),
    death('Queue for the', 'rollercoaster', 'Died in the queue for the rollercoaster. The sign said "90 minutes from here".'),
  ], [
    death('Pushed in at', 'the front', 'Pushed in at the front. The people behind had been standing there since six.'),
  ]),
];

/** @type {Rule[]} */
const OTHER = [
  back('mortgage', 'Anybody with a mortgage. The bank was here first.', [
    pocket('letter', 'A letter from the bank. Twenty-six years to go.'),
    pocket('letter', 'A mortgage, folded very small, as if that helped.'),
    also('lied', claim('I finally own my own home.', 'letter', 'The mortgage. The bank owns everything up to the door handle.')),
    bad(10, 'Took out a mortgage for a parking space.'),
  ], [
    pocket('letter', 'A letter from the bank: "Paid in full." It has been framed, and then unframed for the trip.'),
    good(12, 'Paid off the mortgage. Died the same week, but smug.'),
  ]),
  back('meeting', 'Anybody who died in a meeting. It had another hour to go.', [
    death('In a meeting.', 'Slide 41', 'Died in a meeting, on slide 41. The meeting was about shorter meetings.'),
    death('In a meeting,', 'camera off', 'Died in a video meeting with the camera off. The others said goodbye and thanked them for the input.'),
    death('Any other', 'questions?', 'Died in a meeting, at "any other questions?". Somebody had one.'),
  ], [
    death('On the way to', 'a meeting', 'Died on the way to a meeting. Looks rested.'),
    death('Email. Could', 'be a meeting', 'Read an email that said "let\'s turn this into a meeting".'),
  ]),
  back('ringing', 'Anybody whose phone is still ringing. We are not answering that.', [
    pocket('phone', 'A phone, and it is ringing. It says "Mum". It has said that eleven times.'),
    pocket('phone', 'A phone, ringing. It is about the car\'s extended warranty.'),
    pocket('phone', 'A phone, still ringing, with a song nobody has had as a ringtone since 2006.'),
  ], [
    pocket('phone', 'A phone with a dead battery. They look peaceful, both of them.'),
    pocket('phone', 'A phone on silent. Forty missed calls, and a very calm face.'),
  ]),
  back('twin', 'One twin on their own. We only take the set.', [
    job('Twin. The other one is running late'),
    pocket('photo', 'A photo of two identical babies. One is circled, with a question mark.'),
    death('Wrong twin', 'fell off', 'Went up the ladder instead of a twin brother. The other one is at home, telling it well.'),
  ], [
    job('Triplet. The other two are behind them in the line, arguing'),
    pocket('photo', 'A photo of two people in the same jumper. They are not related, they are just happy.'),
  ]),
  back('agent', 'Estate agents. Downstairs says they have started showing people round.', [
    job('Estate agent', 'tie'),
    job('Estate agent. Calls this place "full of potential"', 'tie'),
    pocket('cards', 'Business cards. "Estate agent. Cosy means small. Character means damp."'),
  ], [
    job('Secret agent. It says so on the card', 'sunglasses'),
    job('Travel agent. Says they had us down for next week', 'tie'),
  ]),
  back('parcel', 'Anybody who still has a parcel at the neighbour\'s.', [
    pocket('paper', 'A slip from the postman: "Your parcel is at number 9." Number 9 has been wearing it.'),
    pocket('paper', 'Three slips from the postman. Nobody has ever been so not at home.'),
    also('lied', claim('I tidied everything up before I left.', 'paper', 'A slip from the postman. "Parcel at the neighbour\'s." The neighbour is not speaking to anybody.')),
  ], [
    pocket('paper', 'A slip from the postman, crossed out. "Collected. Neighbour now knows everything."'),
  ]),
  back('sign', 'Anybody who died ignoring a sign. We want them to read it again.', [
    death('Sign said no', 'swimming', 'The sign said "no swimming". It had a picture. The picture was very accurate.'),
    death('Sign: do not', 'feed them', 'The sign said "do not feed the crocodiles". Technically, that is what happened.'),
    death('Sign: high', 'voltage', 'The sign said "high voltage". Leaned on the sign.'),
    death('Sign said', 'wet floor', 'Ignored the wet floor sign, and then landed on it.'),
  ], [
    death('Reading a', 'sign', 'Was reading a sign very carefully. It said "caution, forklifts".'),
    death('A sign. It', 'fell off', 'A sign fell off a building. It said "safety first".'),
  ]),
  back('library', 'Anybody with a library book out. It is due before they are.', [
    pocket('book', 'A library book, due on Friday. "Living Longer, Volume 2".'),
    pocket('book', 'A library book from 1987. The fine is bigger than the library.'),
    bad(15, 'Never took a library book back. Got a letter, then a call, then a visit from a very quiet man.'),
  ], [
    pocket('book', 'A book of their own. They wrote their name in it, and then in everybody else\'s.'),
  ]),
  back('oven', 'Anybody who left the oven on. We would like that looked at first.', [
    claim('I have the feeling I forgot something.', 'photo', 'A photo of the kitchen, taken "to be sure". The oven is on.'),
    bad(20, 'Left the oven on. It is on now.'),
    pocket('timer', 'A kitchen timer with four minutes left on it. The oven is on at home.'),
  ], [
    claim('I went back three times to check the oven.', 'photo', 'Three photos of an oven. Off, off, and off with a thumb in the picture.'),
    bad(17, 'Left the fridge open. The penguins were a nice touch.'),
  ]),
  counts('good', 0, 'camera', 'Good deeds done on camera do not count.', [
    good(120, 'Gave a homeless man a sandwich, on camera. It took three takes, and he had to give it back twice.'),
    good(140, 'Planted a tree on camera. Took it home afterwards.'),
    good(110, 'Hugged an orphan on camera. The orphan was thirty and an actor.'),
    good(135, 'Paid for a stranger\'s shopping on camera. Zoomed in on the stranger crying.'),
    good(125, 'Rescued a kitten from a tree, on camera. The first shot is of the kitten being put up there.'),
  ], [
    good(48, 'Fixed the roof of a camera shop. For nothing.'),
    good(52, 'Paid for a stranger\'s shopping, and ran, so nobody could say thank you.'),
  ]),
  counts('good', 0, 'december', 'Good deeds done in December do not count. Everybody is nice in December.', [
    good(115, 'Served soup to the homeless on 24 December. Was home by four.'),
    good(130, 'Gave a fortune to charity on 30 December, for tax reasons.'),
    good(105, 'Forgave a brother in December. Took it back in January.'),
    good(125, 'Visited grandma in December. She thought it was the man about the gas.'),
    good(118, 'Gave the postman a present in December, and asked what he had got them.'),
  ], [
    good(55, 'Served soup to the homeless in July, when nobody is looking.'),
    good(47, 'Visited grandma in March, for no reason. She checked for a fever.'),
  ]),
  counts('bad', 0.5, 'ex', 'Bad deeds against an ex count half. We have read the messages.', [
    bad(120, 'Signed an ex up for eleven newsletters and one cult.'),
    bad(140, 'Hid a prawn in an ex\'s curtain rail. In May.'),
    bad(110, 'Taught an ex\'s parrot one new sentence.'),
    bad(130, 'Sent flowers to an ex\'s wedding, with a card: "See you at the next one."'),
    bad(150, 'Bought the house next to an ex, and a drum kit.'),
  ], [
    bad(45, 'Sent an exchange student to the wrong country.'),
    bad(50, 'Hid a prawn in a hotel curtain rail. No reason given.'),
  ]),
  counts('bad', 0, 'coffee', 'Bad deeds done before coffee do not count. We are not monsters.', [
    bad(95, 'Shouted at a nun. Before coffee.'),
    bad(105, 'Told a child the truth about the hamster. Before coffee.'),
    bad(90, 'Fired somebody by text, before coffee. It was the wrong number, and the wrong company.'),
    bad(100, 'Drove over a snowman, before coffee, and then back over it.'),
    bad(110, 'Ended a marriage of twenty years before coffee. It was the parents\' marriage.'),
  ], [
    bad(40, 'Shouted at a nun. After coffee.'),
    bad(44, 'Shouted at the coffee.'),
  ]),
];

const RULES = [...DOWN, ...UP, ...OTHER];

module.exports = { DOWN, UP, OTHER, RULES };
