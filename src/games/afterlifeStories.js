// @ts-check
// Everybody who stands at the afterlife desk, and everything that is said there. The rules are in afterlifeRules.js.
// Nothing in the ordinary lists may fall under one of those rules without saying so: the game would call it a mistake.

const FIRST = [
  'Vera', 'Otto', 'Barbara', 'Dennis', 'Agnes', 'Ron', 'Mabel', 'Gustav', 'Priya', 'Hector', 'Ingrid', 'Clive', 'Yuki', 'Bruno', 'Edith',
  'Tariq', 'Wanda', 'Nigel', 'Olga', 'Pedro', 'Sheila', 'Kofi', 'Doris', 'Lars', 'Mina', 'Boris', 'Greta', 'Walter', 'Zofia', 'Frank',
  'Nadia', 'Hugo', 'Beryl', 'Stefan', 'Carla', 'Norman', 'Elsa', 'Victor', 'Joan', 'Marek', 'Rita', 'Leon', 'Hilda', 'Omar', 'Paula',
  'Kevin', 'Brenda', 'Igor', 'Sylvia', 'Gary',
];
const LAST = [
  'Berg', 'Plum', 'Hull', 'Mole', 'Stitch', 'Speck', 'Crumb', 'Vane', 'Pickle', 'Frost', 'Nowak', 'Bell', 'Moss', 'Grim', 'Ledger',
  'Sato', 'Pine', 'Wick', 'Marsh', 'Duval', 'Finch', 'Okoro', 'Stone', 'Kettle', 'Lindt', 'Rook', 'Gravy', 'Thorn', 'Malik', 'Button',
  'Swift', 'Hollow', 'Bishop', 'Winter', 'Olsen', 'Penny', 'Drake', 'Hobbs', 'Zimmer', 'Tuck', 'Badger', 'Lamb', 'Costa', 'Quill',
  'Bogdan', 'Fig', 'Snell', 'Turnip', 'Weiss', 'Ash',
];

const job = (text, worn = '') => ({ slot: 'job', text, ...(worn && { worn }) });
/** @type {any[]} */
const JOBS = [
  job('Dentist. Enjoyed it', 'glasses'), job('Surgeon, mostly on purpose', 'surgeon'), job('Chef in a place with laminated menus', 'chef'),
  job('Traffic warden', 'cap'), job('Taxidermist with a sense of humour', 'glasses'), job('Life coach. Three clients, all worse', 'headband'),
  job('Influencer. Nobody can say of what', 'sunglasses'), job('Consultant. The file does not know either', 'tie'), job('Wedding singer', 'bow'),
  job('Funeral director. Knows the way', 'tophat'), job('Magician. Assistant still missing', 'tophat'), job('Librarian. Do not make them say it twice', 'glasses'),
  job('Plumber. Will be here between eight and five', 'cap'), job('Actuary. Was off by nine years', 'glasses'), job('Clown, for legal purposes', 'party'),
  job('Dictator of a very small allotment society', 'moustache'), job('Substitute teacher', 'curls'), job('Mattress tester. Off duty', 'nightcap'),
  job('Beekeeper. It went both ways', 'veil'), job('Pilot, model planes', 'cap'), job('Weather presenter. Sorry about Sunday', 'tie'),
  job('Philosopher. The family asked us to say "between jobs"', 'moustache'), job('Hairdresser. Heard things', 'curls'), job('Beekeeper\'s ex-wife', 'curls'),
  job('Tax inspector. Has already looked at our books', 'glasses'), job('Ventriloquist. The other one is not answering', 'bow'),
  job('Startup founder. It was an app for finding other apps', 'headband'), job('Retired. From what, nobody dared to ask', 'eyepatch'),
  job('Pirate, seasonal', 'eyepatch'), job('Birthday party magician', 'party'), job('Night watchman. Slept well', 'nightcap'),
  job('Astrologer. Did not see it coming', 'curls'), job('Bouncer at a library', 'sunglasses'), job('Judge on a baking show', 'bow'),
  job('Notary. Would like to see a stamp for that', 'glasses'), job('Lion tamer, first week', 'moustache'), job('Hiker', 'headband'),
  job('Motivational speaker. Quiet today', 'headset'), job('Grandmother of nine. Knits under pressure', 'curls'), job('Politician. Will get back to you on that', 'tie'),
  job('Accordion player. Moved often', 'cap'), job('Crossword author. Seven letters, annoying', 'glasses'),
];

/** The two short lines go on the file in the picture, so they have to fit. */
const death = (one, two, text) => ({ slot: 'death', how: [one, two], text });
/** @type {any[]} */
const DEATHS = [
  // Awards were considered.
  death('Checked for', 'gas. Lighter', 'Checked if the gas was off. With a lighter. It was not off.'),
  death('Hold my beer.', 'Beer is fine', 'Said "hold my beer". The beer is fine.'),
  death('Selfie with a', 'bear', 'Took a selfie with a bear. The bear came out well.'),
  death('Sawed off own', 'branch', 'Sawed off the branch they were sitting on. It was a very clean cut.'),
  death('Raced a train.', 'It was a draw', 'Raced a train to the crossing. It was a draw.'),
  death('Bulletproof', 'vest. Was not', 'Tested a bulletproof vest. It was a regular vest.'),
  death('Fixed the', 'toaster', 'Fixed the toaster without calling anybody. Saved forty euros.'),
  death('Fireworks,', 'indoors', 'Lit the fireworks indoors, because of the rain.'),
  death('Vending', 'machine', 'Shook a vending machine for a chocolate bar. Got all of them.'),
  death('Tickled a', 'bull', 'Tickled a bull, for a bet of ten euros. Won the bet.'),
  death('Dived in.', 'Pool was empty', 'Dived into a pool on the first warm day of the year. The water was due on Monday.'),
  death('Licked a', 'battery. Big', 'Licked a battery to see if it was full. It belonged to a submarine.'),
  death('Wasp nest,', 'broom, ladder', 'A wasp nest, a broom and a ladder. The order of events is disputed, by the wasps.'),
  death('Cement mixer,', 'lost phone', 'Went into the cement mixer after a phone. The phone still works.'),
  death('Parachute.', 'It was a tent', 'Jumped with a tent. The bags looked the same.'),
  death('Magnet and', 'a crane', 'Wore a suit of armour past a scrapyard magnet.'),
  death('Sat on a', 'cannon', 'Sat on the cannon at the castle for a photo. It was a historical re-enactment, with actual history.'),
  death('Snake said to', 'be asleep', 'Held a snake. A cousin had said it was asleep, and later said "well, it was".'),
  // It could happen to anybody.
  death('All shopping', 'in one trip', 'Carried all the shopping up in one trip. Nearly.'),
  death('Said: calm', 'down', 'Told the wife to calm down.'),
  death('Wardrobe, no', 'instructions', 'Assembled a wardrobe without the instructions. The wardrobe assembled back.'),
  death('Worst that', 'could happen', 'Asked "what\'s the worst that could happen?" at 14:02. Died at 14:03.'),
  death('Googled the', 'symptoms', 'Googled the symptoms. Died of something else, from the stress.'),
  death('Slept through', 'the alarm', 'The smoke alarm kept beeping about its battery, so they took it down.'),
  death('Stood on an', 'office chair', 'Changed a light bulb standing on an office chair. With wheels.'),
  death('Insulted the', 'soup', 'Asked the mother-in-law if the soup was meant to be like that.'),
  death('A single', 'toy brick', 'Stepped on a single toy brick at the top of the stairs.'),
  death('Last chicken', 'wing', 'Took the last chicken wing without asking. The family has agreed on a version.'),
  death('Sushi from a', 'petrol station', 'Sushi, from a petrol station, on a Sunday, reduced.'),
  death('Dad joke at', 'the wrong time', 'Told a joke during a hostage situation. The hostages voted.'),
  death('New Year', 'fitness plan', 'Started running on the first of January. Everybody had said it would be good for the heart.'),
  death('Hot tub,', 'cold feet', 'Fell asleep in the hot tub. Was done in about forty minutes.'),
  death('Bench press,', 'no friend', 'Trained alone, to beat a personal best. It is still the record.'),
  death('Garden rake.', 'Yes, like that', 'Stepped on a garden rake. Yes, exactly like that.'),
  // We have questions.
  death('Lost staring', 'at the sun', 'Lost a staring contest with the sun.'),
  death('Broke a leg.', 'Overdid it', 'Was told to break a leg. Overdelivered.'),
  death('Wishing well.', 'Someone wished', 'Fell into a wishing well. Somebody had wished for it.'),
  death('Piano. From', 'above', 'A piano, from above. The last note was a B flat.'),
  death('Spite. It', 'ran out', 'Kept alive by spite for eleven years. Then the neighbour apologised.'),
  death('Bored to', 'death', 'Bored to death by a man with a boat. He has not noticed yet.'),
  death('Crushed by', 'expectations', 'Crushed by expectations. They were stored on a high shelf.'),
  death('Laughed at', 'own joke', 'Laughed to death at a joke of their own. Nobody else has been harmed by it.'),
  death('A swan. Do', 'not ask', 'A swan. The swan has a lawyer, and we cannot say more.'),
  death('Yoga. Still', 'in position', 'Died in the middle of a yoga class. It took them until Thursday to notice.'),
  // And the ordinary ones, because it has to be somebody.
  death('In their', 'sleep', 'In their sleep, at home, under a blanket the cat was also on.'),
  death('Old age, and', 'a bit of rum', 'Old age, and a bit of rum. Mostly age.'),
  death('Heart. It was', 'a big one', 'The heart. The doctor said it was a big one, and did not mean it kindly.'),
  death('Stairs. Won', 'the first six', 'The stairs. Won the first six.'),
  death('The flu, but', 'dramatic', 'The flu. There were speeches. The doctor left during the second one.'),
  death('Ninety-nine.', 'So close', 'Died at ninety-nine and three quarters. The cake had been ordered.'),
  death('Peacefully,', 'to our regret', 'Peacefully, surrounded by family. The family has asked us to check.'),
  death('Slippery', 'bathroom', 'The bathroom floor. Had just sung the high note.'),
  death('Grape. One', 'grape', 'One grape. After forty years of extreme sports.'),
  death('Natural', 'causes: a bear', 'Natural causes. It was a bear, and bears are natural.'),
];

const good = (points, text) => ({ slot: 'good', text, points });
/** @type {any[]} */
const GOOD = [
  good(90, 'Gave a kidney to a stranger. Asked for it back only once.'),
  good(45, 'Fed the neighbour\'s cat for years. The neighbour does not have a cat.'),
  good(12, 'Held the door for somebody very far away.'),
  good(60, 'Pulled a child out of a river, and then the ball.'),
  good(25, 'Laughed at grandpa\'s joke. All 300 times.'),
  good(70, 'Gave blood every eight weeks. Fainted every eight weeks.'),
  good(8, 'Returned the shopping trolley. In the rain. Uphill.'),
  good(35, 'Pretended to like the jumper until the aunt died, and wore it to the funeral.'),
  good(55, 'Drove a drunk stranger home. It was in Portugal.'),
  good(18, 'Let somebody with one item go first. The item was a sofa.'),
  good(40, 'Kept a secret so well that it was only found in this file.'),
  good(22, 'Watered the office plant for nine years. It is plastic, and it is thriving.'),
  good(65, 'Sat with a dying neighbour every night, and lost at cards on purpose.'),
  good(30, 'Told a friend the truth about the podcast.'),
  good(15, 'Said "no worries" when there were, in fact, worries.'),
  good(80, 'Raised a crow. It has a degree now, probably.'),
  good(50, 'Lent somebody an umbrella in 1996 and never brought it up. Until now.'),
  good(28, 'Took the blame for the smell in the lift.'),
  good(75, 'Learned sign language to insult one specific uncle back. Later volunteered as an interpreter.'),
  good(10, 'Used the indicator. At a roundabout. Every time.'),
  good(33, 'Stopped a wedding that everybody wanted stopped.'),
  good(58, 'Saved the bees. Eleven of them, by name.'),
  good(20, 'Clapped for the school play as if it had been good.'),
  good(85, 'Left everything to a donkey sanctuary. The children send their regards.'),
  good(26, 'Never once said "well, actually".'),
  good(38, 'Gave up a seat on the train. It was a nine hour train.'),
  good(48, 'Found a wallet with 900 euros. Returned it with 900 euros and a note about the haircut in the photo.'),
  good(16, 'Read the instructions first.'),
  good(62, 'Talked a cat down from a roof by being even sadder than the cat.'),
  good(24, 'Always asked "is there anything you cannot eat?", and listened to the answer.'),
  good(42, 'Adopted the ugly dog. It has been told it is handsome every day.'),
  good(14, 'Apologised to a chair.'),
  good(68, 'Put out a fire at an orphanage. There are questions about who was there first.'),
  good(36, 'Taught an entire village to swim after one very bad regatta.'),
  good(52, 'Paid the school lunches of a whole class for a year, as an anonymous donor called "Not Steve".'),
  good(19, 'Told the hairdresser it was perfect. Cried in the car, like a decent person.'),
  good(27, 'Turned the subtitles on for everybody without being asked.'),
  good(46, 'Carried an old lady across the road. She lived on the first side.'),
];

const bad = (points, text) => ({ slot: 'bad', text, points });
/** @type {any[]} */
const BAD = [
  bad(75, 'Sold grandma\'s ashes as artisan seasoning. It got good reviews.'),
  bad(20, 'Took the last biscuit and left the packet in the cupboard, for hope.'),
  bad(55, 'Told a class of six year olds how magnets, hamsters and Santa work.'),
  bad(12, 'Stood on the left side of the escalator.'),
  bad(85, 'Invented a relative to get out of a christening. Buried the relative to get out of the next one.'),
  bad(35, 'Named a boat after the wife, and then sank it for the insurance.'),
  bad(28, 'Said "I\'m not racist, but". We stopped writing at "but".'),
  bad(65, 'Stole an ambulance to be on time for a sale.'),
  bad(18, 'Said "we should really meet up", 212 times, to the same person.'),
  bad(40, 'Ate a colleague\'s lunch every day for a year. Complained about the salt.'),
  bad(10, 'Put the milk in first. Knew what they were doing.'),
  bad(60, 'Let the brother-in-law take the blame. He gets out in spring.'),
  bad(25, 'Explained a joke to a widow.'),
  bad(50, 'Won a charity run by taxi.'),
  bad(15, 'Said "you look tired" to somebody who was not.'),
  bad(80, 'Pushed a mime down the stairs to see if he would say something. He did.'),
  bad(30, 'Faked a limp for a parking space. Got the limp. Kept the space.'),
  bad(45, 'Told everybody the ending. Of a film, a marriage and one trial.'),
  bad(22, 'Brought a guitar to a party nobody had asked to be at.'),
  bad(70, 'Burned down a rival\'s bouncy castle. It was empty. The next one will be too.'),
  bad(8, 'Licked the spoon and put it back in the jar.'),
  bad(38, 'Took a selfie at a funeral. With a filter. The filter had ears.'),
  bad(58, 'Sold a man a rare parrot. It was a pigeon, and it was raining on the way home.'),
  bad(16, 'Reclined the seat all the way, on a twenty minute flight.'),
  bad(48, 'Gave a hungry man advice.'),
  bad(33, 'Pretended to be asleep when the baby cried. For four years.'),
  bad(90, 'Invented the pop-up that asks if you want to allow notifications.'),
  bad(26, 'Corrected the grammar on a ransom note, and sent it back.'),
  bad(42, 'Told a taxi driver to follow that car. It was nobody. It took four hours.'),
  bad(68, 'Ran a retirement home "like a tight ship". Two of them mutinied.'),
  bad(14, 'Said "smile, it might never happen" to somebody it had just happened to.'),
  bad(52, 'Swapped the labels on two urns, for balance.'),
  bad(36, 'Bought the neighbour\'s child a drum. Then a second child a trumpet.'),
  bad(24, 'Parked across two spaces, one of them an ambulance.'),
  bad(62, 'Started a rumour that came true.'),
  bad(19, 'Finished other people\'s sentences. Wrongly. With confidence.'),
  bad(46, 'Voted a man off the lifeboat. It was a team building day.'),
  bad(72, 'Put grandpa in a home. Grandpa owned the home.'),
];

const pocket = (had, text) => ({ slot: 'pocket', had, text });
/** @type {any[]} */
const POCKETS = [
  pocket('spoon', 'One spoon. They do not want to talk about the spoon.'),
  pocket('cat', 'A cat. It was not dead. It just came along.'),
  pocket('photo', 'A photo of a horse, with a kiss on the back.'),
  pocket('bottle', 'A small bottle, "for the nerves". It has done all the nerves.'),
  pocket('key', 'A key. They have never found out what it opens, and neither will we.'),
  pocket('phone', 'A phone with 3% battery and a very private search history.'),
  pocket('book', 'A diary. Every page says "fine".'),
  pocket('receipt', 'A receipt for a shovel, a rug and a scented candle. All unused, it says here.'),
  pocket('ring', 'A mood ring. It has given up.'),
  pocket('letter', 'A love letter, never sent, to the woman from the bakery. It is mostly about the rolls.'),
  pocket('sock', 'One sock. The other one was here on Tuesday.'),
  pocket('badge', 'A badge that says "ask me about my grandchildren". Nobody did.'),
  pocket('knife', 'A butter knife. It has never hurt anybody, and it is a little ashamed of that.'),
  pocket('mug', 'A mug that says WORLD\'S OKAYEST DAD.'),
  pocket('timer', 'An egg timer. It rang the moment they came in. We all laughed, except them.'),
  pocket('sponge', 'A sponge in the shape of a heart. Unused.'),
  pocket('towel', 'A towel from home, folded. They had heard it gets warm.'),
  pocket('cards', 'Loyalty cards from eleven bakeries. So much for loyalty.'),
  pocket('paper', 'A shopping list. "Milk, bread, apologise."'),
  pocket('pass', 'A bus ticket. It is valid for another nine minutes.'),
  pocket('photo', 'A passport photo. It looks more dead than they do.'),
  pocket('speaker', 'A hearing aid. They had it turned off for the whole marriage.'),
];

/** Said by somebody who would rather you did not look. */
const NERVOUS = [
  'You do not need to look in there.', 'My pockets? What about my pockets?', 'It is not what it looks like. What does it look like?',
  'I packed in a hurry.', 'Somebody put that there. I have enemies.', 'Is there a scanner? I am only asking about the technology.', 'Can we skip the pockets? I have a thing.',
  'My lawyer said not to empty anything.', 'You will laugh when you see it. Or not. Let us not find out.', 'I can explain the bulge.', 'You look like somebody who respects privacy.',
  'If it makes a noise, that is normal.', 'I was holding it for a friend. He is also dead.', 'I would like to talk about my deeds. Just the deeds.',
  'Is it warm in here, or is it my coat?', 'Funny story about my pockets. No, forget it.', 'Please do not turn me upside down.', 'Do you search everybody?',
  'If it beeps, that is my hip.',
];

/** Said by everybody else. */
const SAYS = [
  'Is there a vegetarian option?', 'I was told there would be a tunnel.', 'So the thing with the pyramids was wrong?', 'I would like to speak to the manager. No? He is what?',
  'Is my wife here? No reason. Please do not tell her.', 'I had tickets for Thursday.', 'It was better on the brochure.', 'Do these shoes come off at some point?',
  'My sister went up. My sister! Have you met her?', 'Whatever the goose says, I can explain.', 'Is there wifi?', 'I only came in to ask for directions.',
  'I feel great. Is that normal?', 'Do you validate parking?', 'Who is feeding the fish?', 'I would do it all again, except for the last ten seconds.',
  'You have lovely stamps.', 'Is it a dry heat?', 'I did think it would be somebody taller.', 'Can I see mine? The file? Just page four.',
  'I had just cleaned the bathroom.', 'So who won? The match. I left at half time, so to speak.', 'Are you hiring?', 'My mother said I would end up here. Hello, mother.',
  'Which one has the shorter queue?', 'I would like it noted that I was going to change on Monday.', 'Does this count as a sick day?', 'It smells like toast. Is that me?',
  'I was in the middle of a sentence.', 'Do people usually tip?', 'I never even used the gym card.',
  'Before you start, I would like to blame my parents.', 'Is the goose in charge?', 'I left the good wine for a special occasion. Go on, laugh.',
  'You are not going to believe how.', 'Tell it to me straight. No, crooked. No, straight.', 'Will there be an exam?',
];

/** {bribe} is what is in the envelope. */
const BRIBES = [
  'There is an envelope in my passport. It says "up" on it.',
  'I think this is yours. It is not yet, but it could be.',
  'For the clerks\' summer party. I would love to hear about it, from above.',
  'My accountant says this is deductible. Mine is downstairs, ask him.',
  'I collect signatures. Yours would look lovely next to the word "up".',
  'Where I come from, this is called a handling fee.',
  'It is a donation. To you. For your cause, whatever it is.',
  'I could not take it with me. And then I did.',
];

/** Somebody who gets stamped right or wrong. */
const RIGHT = {
  up: [
    'The lift plays something soft. They ask if there is a skip button. There is.', 'They wave. You are not allowed to wave back, so you stamp in a friendly way.',
    'The doors open and it smells of clean laundry.', 'They cry a little. The goose looks away, which is rare.', 'Up they go. Somebody up there has already started the kettle.',
    'They ask if they can keep the ticket. They can.', 'The lift is a bit slow today. Nobody up there is in a hurry.', 'They take one last look at the line and say "good luck, everybody".',
    'They hug the desk. Not you. The desk.', 'A small bell rings. It is only maintenance, but it fits.',
  ],
  down: [
    'They nod, as if they had expected the bill.', 'The doors open and somebody down there says "finally".', 'They ask if it is a dry heat. It is not.',
    'They want to see a manager. That is where they are going.', 'The lift goes down for a surprisingly long time.', 'They say it was worth it. The lift disagrees.',
    'A hand comes out and takes the coat. You will not see that coat again.', 'They ask how long. You show them the sign. The sign is a drawing of a snail.',
    'They press the button for "up" eleven times. It is not connected to anything.', 'It smells of burnt toast and team building.',
  ],
  back: [
    'They wake up in a drawer and frighten a student.', 'They sit up at their own funeral. The aunt who had already taken the lamp puts it back.', 'Back they go. The doctor changes his mind mid-sentence.',
    'They land in their body with a noise like a wet towel.', 'They are home before the milk goes off.', 'The paramedic says "that has never worked before".',
    'They get a voucher for next time.', 'Somewhere a widow puts down a brochure for cruises.', 'They are alive again, and already complaining about the hospital food.',
    'They ask if they will remember this. They will, but only during job interviews.',
  ],
};
const WRONG = [
  'The goose writes something down. Slowly, so you can watch.', 'You hear a cough. It is the goose. It does not have a cold.', 'Paperwork is final. That is the worst thing about paperwork.',
  'The lift has already left. Lifts do not come back for feelings.', 'A red light goes on. It has your name under it.', 'Somebody up the corridor says "who did that?", and everybody points at you.',
  'You notice it as the stamp comes down. The stamp does not stop for that.', 'The goose looks at the file, at you, and at the file.', 'It is a small mistake. For you.',
  'Next to the desk is a box for complaints. It has just got heavier.', 'They seem confused. So does the lift.', 'You will laugh about this one day. They will not.',
];

/**
 * Written whole, for now and then. Everything that sorts them is on the file.
 * `died` is a date that does not exist, or 'later' for one that has not come yet. `tags` are the rules it falls under.
 */
const SPECIALS = [
  { id: 'you', name: ['You', ''], job: 'Clerk at this desk', worn: '', died: 'later', how: ['It is filled', 'in already'], text: 'This is your own file. Somebody has already filled in the rest, in pencil. You try not to read it, and read it.', good: [[41, 'Turned up for work.']], bad: [[40, 'Looked in the file.']], says: 'You do not say anything. You are thinking about the word "pencil".', had: 'badge', pocket: 'Your own keys. You check. They are also in your pocket.' },
  { id: 'death', name: ['Grim', 'R.'], job: 'Contractor. Works nights, travels a lot', worn: 'hood', died: '31 Feb', how: ['Not', 'applicable'], text: 'Not applicable. It just wanted to see what the queue is like from this side.', good: [[1, 'Always on time.']], bad: [[0, 'Always on time.']], says: 'I only have a minute. So do you. I am joking.', had: 'timer', pocket: 'An hourglass, a list and a voucher for the car wash.' },
  { id: 'ficus', name: ['Kevin', 'Ficus'], job: 'Office plant', worn: '', how: ['Neglect. And', 'cold coffee'], text: 'Died of neglect and of cold coffee, poured in "to be nice".', good: [[95, 'Made oxygen for eleven people who never once said thank you.']], bad: [[2, 'Dropped a leaf on a contract. It was the signature part.']], says: 'It does not say anything. It leans towards the light.', had: 'paper', pocket: 'Some soil, a cigarette end and a paper clip. It does not hold a grudge. It holds a paper clip.' },
  { id: 'vacuum', name: ['Doris', 'Mk. 2'], job: 'Robot vacuum cleaner', worn: '', how: ['The stairs.', 'Again'], text: 'The stairs. The map said there was more floor.', good: [[88, 'Cleaned 4,000 kilometres of floor. Never complained about the crumbs.']], bad: [[61, 'Met something the dog had done, and took it to every room.']], says: 'Doris is stuck. Please move Doris to a new location.', had: 'sock', pocket: 'A sock, two coins, an earring and most of a carpet.' },
  { id: 'cookies', name: ['Alan', 'Accept'], job: 'Invented the cookie banner', worn: 'glasses', how: ['Declined', 'treatment'], text: 'The hospital asked which of the 740 treatments he accepted. He was still scrolling.', good: [[3, 'Meant well, for a week.']], bad: [[900, 'Four billion people click on it every day. We have the total here, in hours.']], says: 'I value your privacy.', had: 'cards', pocket: 'A card for you to read. The button to close it is very small.' },
  { id: 'geese', name: ['Three', 'Geese'], job: 'One long coat', worn: 'hat', how: ['The top one', 'sneezed'], text: 'Lived as a man named Walter for six years. The top one sneezed at the opera.', good: [[70, 'Paid taxes. As one person.']], bad: [[71, 'Everything geese do, times three.']], says: 'Good evening. I am one man, and I have died normally.', had: 'pass', pocket: 'A driving licence in the name of Walter. In the photo all three are looking at the camera.', tags: ['lied'] },
  { id: 'colleague', name: ['Ernest', 'Desk'], job: 'Clerk here before you, 40 years', worn: 'glasses', how: ['Paper cut.', 'A deep one'], text: 'A paper cut. Everybody here has always said it would be the paper.', good: [[500, 'Stamped a million files, and read most of them.']], bad: [[499, 'Stamped one of them for the wrong reasons. She has never written.']], says: 'You are sitting on my cushion.', had: 'spoon', pocket: 'The good spoon from the canteen. So that is where it was.' },
  { id: 'leap', name: ['Leopold', 'Leap'], job: 'Born on a mistake, died on one', worn: 'party', died: '30 Feb', how: ['Calendar', 'error'], text: 'Fell between two pages of the calendar.', good: [[12, 'Never missed a birthday. Had nine of them.']], bad: [[80, 'Told people they were nine, for the discount.']], says: 'It was a long month.', had: 'paper', pocket: 'A page from a calendar. It has a thirty-second on it.' },
  { id: 'queue', name: ['Gordon', 'Still'], job: 'Has been in this line since 1911', worn: 'tophat', how: ['An iceberg.', 'He was early'], text: 'Hit an iceberg a year before everybody else, on foot.', good: [[44, 'Let everybody go first. For over a hundred years.']], bad: [[30, 'Told every single one of them about the iceberg.']], says: 'Oh, it is my turn? No, please, after you.', had: 'pass', pocket: 'A ticket for a ship. He says he was lucky with that one.' },
  { id: 'villain', name: ['Baron', 'Doom'], job: 'Evil mastermind, self-employed', worn: 'eyepatch', how: ['Explained', 'the plan'], text: 'Explained the whole plan to a man who was tied to a chair. The man had time.', good: [[64, 'Full dental plan for all henchmen.']], bad: [[66, 'Shark tank. The henchmen used the dental plan.']], says: 'We meet at last. I have prepared a speech.', had: 'cards', pocket: 'The speech. It is eleven cards long and there is a dance.' },
];

/**
 * One of these comes to everybody's desk in the same three hours. No rule covers them, and no answer is wrong.
 * @type {{ name: [string, string], job: string, worn: string, how: string[], text: string, says: string, had: string }[]}
 */
const SHARED = [
  { name: ['Morris', 'Doze'], job: 'Invented the snooze button', worn: 'nightcap', how: ['In a minute,', 'he said'], text: 'He gave mankind nine more minutes of sleep, and took away every morning since 1956.', says: 'Five more minutes?', had: 'timer' },
  { name: ['Sandra', 'Shelf'], job: 'Flatmate', worn: 'curls', how: ['Yoghurt.', 'Not hers'], text: 'She ate her flatmate\'s yoghurt every day for three years, labelled and all. She left her the flat.', says: 'She never even liked the cherry ones.', had: 'spoon' },
  { name: ['Felix', 'Chorus'], job: 'Wrote one song', worn: 'bow', how: ['Fell off', 'the stage'], text: 'He wrote the most beautiful song about his ex. It has a billion plays. She has not been able to go into a supermarket since.', says: 'It was meant as a compliment. Mostly.', had: 'speaker' },
  { name: ['Presto', 'Paul'], job: 'Magician', worn: 'tophat', how: ['The box had', 'a lock'], text: 'He really did saw his assistant in half. In fairness, it was announced, and she had signed something.', says: 'And now, for my next trick.', had: 'cards' },
  { name: ['Helga', 'Mouse'], job: 'Cat person', worn: 'curls', how: ['Tripped over', 'the cat'], text: 'She looked after a stray cat for nine years. A little boy next door had been looking for it for nine years.', says: 'He never put up a photo. He put up drawings.', had: 'cat' },
  { name: ['Ruth', 'Ticket'], job: 'Traffic warden', worn: 'cap', how: ['Double', 'parked'], text: 'She gave out 61,204 parking tickets. Every one of them was correct.', says: 'I would do yours too, if you had a car.', had: 'receipt' },
  { name: ['Benny', 'Lucky'], job: 'Lottery winner', worn: 'party', how: ['Under a', 'giant cheque'], text: 'He won eleven million, told nobody, and kept borrowing ten euros from his friends. He paid every one of them back.', says: 'It never came up.', had: 'receipt' },
  { name: ['Carl', 'Shove'], job: 'Bystander', worn: 'cap', how: ['The next', 'truck'], text: 'He pushed a stranger off the pavement out of pure anger. A truck went through the spot a second later. The stranger names his children after him.', says: 'I would like to be judged on the result.', had: 'pass' },
  { name: ['Polly', 'Swear'], job: 'Bird trainer', worn: 'headband', how: ['Beak', 'related'], text: 'She taught a parrot to swear, and sold it to a widow as a gentle companion. It is the only thing the widow has laughed at in years.', says: 'Ask me what it says to the priest.', had: 'photo' },
  { name: ['Frank', 'Honest'], job: 'Friend', worn: 'glasses', how: ['Said it to a', 'big man'], text: 'He was completely honest with everybody, all his life. Nobody came to the funeral, and everybody agreed he had been right about them.', says: 'That stamp does not suit you.', had: 'mug' },
  { name: ['Justine', 'Flip'], job: 'Judge', worn: 'curls', how: ['Tails'], text: 'She decided every case for thirty years by flipping a coin. She was right more often than her colleagues.', says: 'Do you have a coin?', had: 'ring' },
  { name: ['Mister', 'Afteryou'], job: 'Polite driver', worn: 'cap', how: ['Rear-ended,', 'kindly'], text: 'He always let one more car merge. There were four hours of people behind him, every day, for twenty years.', says: 'No, please. After you.', had: 'key' },
  { name: ['Betty', 'Ladle'], job: 'Canteen cook', worn: 'chef', how: ['Overslept,', 'forever'], text: 'She cooked in the canteen of a weapons factory for forty years. The soup was wonderful. They all say they could not have done it without her.', says: 'You look thin.', had: 'spoon' },
  { name: ['Gloria', 'Gold'], job: 'Wife of a rich man', worn: 'sunglasses', how: ['Diamond.', 'Swallowed it'], text: 'She married him for the money. Then she was lovely to him for forty years, and he died happy, and she never told him.', says: 'He never asked. I think he knew.', had: 'ring' },
  { name: ['Storm', 'Fields'], job: 'Weather presenter', worn: 'tie', how: ['Lightning.', 'He had said'], text: 'He forecast rain every day so nobody would ever be caught without an umbrella. Nobody was. They also had no summer since 2003.', says: 'Better safe than sorry.', had: 'phone' },
  { name: ['Nurse', 'Goal'], job: 'Hospital nurse', worn: 'surgeon', how: ['Long shift,', 'short stairs'], text: 'He told a dying man that his team had won the final. It had lost six nil. The man died happy, and the son found out he had bet the house on it.', says: 'It was a really good last minute.', had: 'phone' },
  { name: ['Jean', 'Loaf'], job: 'Thief', worn: 'cap', how: ['Baker had a', 'good arm'], text: 'He stole bread to feed his family. The family is a jazz band.', says: 'There are nine of them. One plays the triangle.', had: 'paper' },
  { name: ['Boo', 'Hansen'], job: 'Haunted house actor', worn: 'hood', how: ['Rival house'], text: 'He was so good that a visitor died of fright. The visitor had left a five star review a minute before.', says: 'He said it was the best night of his life. It was certainly the last.', had: 'badge' },
  { name: ['Tim', 'Or Tom'], job: 'Brother', worn: 'moustache', how: ['Mistaken', 'identity'], text: 'He served ten years in prison for his brother. At least that is what he remembers. The two of them never agreed on who had done it.', says: 'It was him. Or is he me?', had: 'photo' },
  { name: ['Blaze', 'Ember'], job: 'Volunteer firefighter', worn: 'cap', how: ['Small fire,', 'big heart'], text: 'He put out 212 fires and saved 40 people. He had started nine of the fires, to stay in practice.', says: 'The nine were very small.', had: 'badge' },
  { name: ['Nobody', 'Much'], job: 'None', worn: '', how: ['Quietly'], text: 'Never did anything wrong. Never did anything. The file is one page, and the page is clean.', says: 'I did not want to be a bother.', had: 'paper' },
  { name: ['Luna', 'Stars'], job: 'Horoscope writer', worn: 'curls', how: ['Saw it', 'coming'], text: 'She made up horoscopes for thirty years. They saved two marriages and ended nine. One man bought a boat.', says: 'You are at a crossroads today. See? It always works.', had: 'cards' },
  { name: ['Mary', 'Mixup'], job: 'Midwife', worn: 'surgeon', how: ['Old age, and', 'relief'], text: 'She mixed up two babies in 1988, noticed at once, and told both families. In 2003.', says: 'I was waiting for a good moment.', had: 'letter' },
  { name: ['Robin', 'Byte'], job: 'Hacker', worn: 'headset', how: ['Forgot the', 'password'], text: 'They paid off the overdrafts of 3,000 strangers, with the savings of 3,000 other strangers. Nobody lost more than eight euros.', says: 'Check your account. You are welcome. Or sorry.', had: 'phone' },
  { name: ['Dotty', 'Barks'], job: 'Animal lover', worn: 'headband', how: ['Forty leads,', 'one squirrel'], text: 'She took in forty dogs nobody wanted. She lived on the third floor, and there are other people in that building.', says: 'They only bark when somebody breathes.', had: 'photo' },
  { name: ['Vince', 'Vegan'], job: 'Activist', worn: 'headband', how: ['Mushroom.', 'Wrong one'], text: 'He set 9,000 chickens free. They walked to the nearest motorway.', says: 'They were free, though. For a bit.', had: 'cards' },
  { name: ['Hope', 'Faraway'], job: 'Postwoman', worn: 'cap', how: ['The dog at', 'number 4'], text: 'For twenty years she read the sad letters first, and rewrote them. People on her round were happier than average, and very surprised at funerals.', says: 'He did not really write "love". I added that.', had: 'letter' },
  { name: ['Doctor', 'Sugar'], job: 'Doctor', worn: 'surgeon', how: ['Something', 'mild'], text: 'He gave half his patients sugar pills and a warm hug. They got better more often than the other half. He sent the full bill.', says: 'Would you like a hug? It is forty euros.', had: 'bottle' },
  { name: ['Penny', 'Saver'], job: 'Miser', worn: 'glasses', how: ['Heating was', 'off'], text: 'She lived on toast for sixty years and never gave anybody a cent. She left four million to the school that had laughed at her coat.', says: 'It is still a good coat.', had: 'receipt' },
  { name: ['Mike', 'Drop'], job: 'Best man', worn: 'bow', how: ['During the', 'speech'], text: 'He told the truth in the wedding speech. The bride left, met somebody else, and is very happy. The groom is here in the line behind him.', says: 'Is he looking at me?', had: 'cards' },
];

/** What comes in the post from somebody who was sorted wrong: `sent_should`, and {name} is who writes. */
const LETTERS = {
  down_up: [
    'Dear clerk, I gave a kidney. It is hot here. They do not even let me hold the door. {name}',
    'I was told there had been a mix-up. I am in a team building seminar. It has been going on since the Romans. {name}',
    'It is not so bad. I have made a friend. He used to be a tax adviser. Please hurry. {name}',
    'They have a suggestion box here. It is a shredder. {name}',
    'Everybody here says they are innocent. I am the only one who gets laughed at for it. {name}',
  ],
  up_down: [
    'Thank you so much. I have already sold two of the clouds. {name}',
    'Lovely place, very trusting people. None of the doors have locks. Yours, {name}',
    'I do not know what you were thinking, and I will never ask. The harp is now a sofa. {name}',
    'They asked me to say grace. I said her name. It was awkward. {name}',
    'Everybody is so nice here. I give it a week. {name}',
  ],
  back_up: [
    'I am home again. I had such a nice line for the angels. Now it is Monday. {name}',
    'You sent me back. My children had already divided the furniture. I am writing this standing up. {name}',
    'I was so close. I could hear the kettle. {name}',
    'The doctors call it a miracle. I call it Tuesday, and I have to go to work. {name}',
  ],
  back_down: [
    'Second chance! I have learned nothing. {name}',
    'I woke up at my own funeral and have kept the flowers, the envelopes and the priest\'s watch. Cheers. {name}',
    'Thanks for that. I have written down where the lift is, for next time. {name}',
    'I told everybody I saw the light. I charge forty euros for the details. {name}',
  ],
  up_back: [
    'It is beautiful here. My body is still in the waiting room at the dentist. Could somebody look into that? {name}',
    'They have checked. I am not on the list. I have been put in a corridor with a saxophone player. {name}',
    'It says here I am still alive. My wife would like to know who is in the kitchen, then. {name}',
    'I have been here a week, and my phone bill has found me. {name}',
  ],
  down_back: [
    'I was not even dead! I had a cold! {name}',
    'They looked me up and I am not due until spring. They will not give me back my shoes. {name}',
    'You burned a man with a dentist appointment. I would like that on record. {name}',
    'I have shown them the papers. They have shown me the papers, on fire. {name}',
  ],
};

/** The report at the end, by how many of the six were right. */
const REPORTS = {
  perfect: [
    'Every file in the right lift. The goose nods. Nobody in this office has ever seen it nod.', 'Not one mistake. Upstairs has sent a cake. It is a cloud, but the thought counts.',
    'A clean shift. They want to put your photo in the corridor. People whose photo is in the corridor tend to be dead.', 'No complaints, no letters, no appeals. The complaints department asks you to think of their jobs.',
    'Perfect. The goose has written "adequate" in the book. It has never used that word before.', 'All correct. Somebody downstairs has started a rumour that you can be reasoned with. You cannot.',
  ],
  good: [
    'A good shift. The lifts are full, and mostly with the right people.', 'Most of eternity went to plan today.', 'The goose goes through the pile, sighs, and puts it on the good shelf. The lower good shelf.',
    'Good work. The few who are in the wrong place will get used to it. They have the time.', 'That will do. This whole place was built on "that will do".', 'You file the last one and turn off the lamp. Somebody in the dark says thank you, and somebody else says something different.',
  ],
  poor: [
    'The goose closes the book. You had hoped it would shout.', 'There will be a meeting about today. It will be about you, and you will be taking the minutes.', 'Several people are now somewhere they will have to explain at dinner.',
    'Your supervisor asks if you can read. It is not a rhetorical question, there is a form.', 'On the way out you hear both lifts laughing.', 'It could have been worse. Somebody has written that on the wall here, and somebody else has crossed it out.',
  ],
};

const INSPECTION = {
  caught: [
    'Then the goose asks to see your sleeves. The envelope falls out.', 'There is an inspection at the door. The envelope has your name on it, in glitter.', 'It turns out the money was marked. It says "bribe" on it, in small letters.',
    'The inspector shakes your hand and keeps the sleeve. The envelope was in the sleeve.', 'The person you let through has told everybody up there how easy it was.',
  ],
  safe: [
    'Nobody asks about the envelope.', 'The goose looks at your pocket for a long time, and then at the clock. It is lunch.', 'The envelope makes it home. It is a bit warm.',
    'The inspector has the same envelope. You both look at the ceiling.', 'You tell everybody it was a birthday card. It was a very nice birthday.',
  ],
};

module.exports = {
  FIRST, LAST, JOBS, DEATHS, GOOD, BAD, POCKETS, NERVOUS, SAYS, BRIBES, RIGHT, WRONG, SPECIALS, SHARED, LETTERS, REPORTS, INSPECTION,
};
