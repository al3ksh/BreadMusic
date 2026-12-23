// @ts-check
// The words of /crime. Amounts are BREAD. No outcome names a sum, because a loss is cut to what is in hand.

/**
 * @typedef {{ weight: number, amount: number, text: string, give?: string, take?: string }} Outcome
 * @typedef {{ label: string, outcomes: Outcome[], needs?: string, unless?: string }} Choice
 * @typedef {{ id: string, title: string, text: string, late: string, choices: Choice[], needs?: string, unless?: string[] }} Story
 */

/** `stories` is how many stories a mark lasts; without it the mark stays until something takes it. */
/** @type {Record<string, { label: string, stories?: number }>} */
const MARKS = {
  raccoon: { label: 'a raccoon' },
  plan: { label: 'a raccoon with a floor plan' },
  respect: { label: "a raccoon's respect", stories: 8 },
  key: { label: 'a small brass key' },
  map: { label: 'a map with one X on it' },
  card: { label: 'the Saturday bun recipe', stories: 10 },
  grudge: { label: "a baker's grudge", stories: 8 },
  starter: { label: 'a sourdough starter named Kevin', stories: 10 },
  aux: { label: "somebody's aux cord", stories: 8 },
  goose: { label: 'a goose that knows your face', stories: 8 },
  moustache: { label: 'an excellent false moustache' },
  tuba: { label: "somebody else's tuba" },
  favour: { label: 'a favour from the allotment chair' },
};

const o = (weight, amount, text, extra = {}) => ({ weight, amount, text, ...extra });
const c = (label, outcomes, extra = {}) => ({ label, outcomes, ...extra });
const s = (id, title, text, late, choices, extra = {}) => ({ id, title, text, late, choices, ...extra });

/** @type {Story[]} */
const STORIES = [
  // The raccoon, in three parts.
  s('bin-meeting', 'Something in the Bin',
    'At midnight the bin behind the bakery is rattling. The lid lifts and a raccoon looks at you, holding half a cinnamon bun. He does not let go of the bun, and he does not look away.',
    'He finishes the bun, closes the lid from the inside, and that is that.',
    [
      c('Offer him a cracker', [
        o(3, 15, 'He takes the cracker and leaves you a coin, sticky on both sides. You both pretend this is normal.'),
        o(2, 0, 'He takes the cracker, then the box, then walks you home. He is on your sofa now.', { give: 'raccoon' }),
      ]),
      c('Go for the bun', [
        o(3, 155, 'Under the bun is a wallet somebody threw out by mistake. You return it, and the reward is generous.'),
        o(3, -90, 'You lose. It is not close, and two neighbours film it.'),
        o(2, 35, 'You get the bun. He respects this so much that he follows you home.', { give: 'raccoon' }),
      ]),
    ], { unless: ['raccoon', 'plan', 'respect'] }),

  s('raccoon-blueprint', 'The Napkin',
    'Your raccoon has drawn on a napkin in jam. It is clearly the floor plan of the biscuit warehouse. There is an arrow, and at the end of the arrow is you.',
    'He waits by the door until sunrise, then eats the napkin.',
    [
      c('Study the napkin', [
        o(3, 25, 'You point out that the north door is painted on a wall. He nods slowly and redraws it, much better.', { give: 'plan', take: 'raccoon' }),
        o(2, 10, 'You hold it upside down for an hour. He takes it back and sighs through his whole body.'),
      ]),
      c('Say you have a job', [
        o(3, 40, 'You go to your job. He sells your lamp while you are out and splits the money fairly.'),
        o(2, -70, 'He accepts this. Then he orders two hundred napkins in your name.'),
      ]),
      c('Do a smaller crime first', [
        o(3, 120, 'You raid the sample tray at the supermarket in shifts. He is a natural, and afterwards he lets you see the real plan.', { give: 'plan', take: 'raccoon' }),
        o(2, -100, 'The smaller crime is a vending machine. It keeps your money and his dignity.'),
      ]),
    ], { needs: 'raccoon' }),

  s('raccoon-heist', 'The Biscuit Warehouse',
    'Two in the morning, outside the biscuit warehouse. The raccoon wears a sock with eye holes and has a second sock for you. Inside, one guard is doing a crossword.',
    'The guard finishes the crossword and goes home. The raccoon gives you a long look and puts both socks away.',
    [
      c('Go in through the vent', [
        o(2, 390, 'You come out with forty tins of the good assortment. The raccoon shakes your hand, takes one biscuit, and retires.', { take: 'plan', give: 'respect' }),
        o(3, -130, 'You fit in the vent for about a metre. The fire brigade are very nice about it and the raccoon denies knowing you.', { take: 'plan' }),
      ]),
      c('Help the guard with seven across', [
        o(4, 100, 'The answer is "shortbread". He is so moved that he gives you a staff discount and the broken stock, and the raccoon retires on it.', { take: 'plan', give: 'respect' }),
        o(2, -20, 'You are sure it is "shortcake". It is not, and he asks you both to leave.'),
      ]),
    ], { needs: 'plan' }),

  s('raccoon-cousin', 'A Visit From the Family',
    'The retired raccoon is at your window with a younger raccoon. The young one has a tiny briefcase. You gather there is a proposal.',
    'They leave a business card. It is a leaf.',
    [
      c('Invest in the briefcase', [
        o(1, 250, 'The briefcase is full of lost arcade tokens, and one of them is solid silver. The family is doing well.'),
        o(1, -110, 'The briefcase is full of briefcase. You have bought a very small one, at a very large price.'),
      ]),
      c('Serve tea and listen', [
        o(3, 45, 'The pitch is forty minutes of chittering. At the end they leave a finder\'s fee under the sugar bowl.'),
        o(1, 10, 'They drink the tea, take the sugar bowl, and call it a soft no.'),
      ]),
    ], { needs: 'respect' }),

  // The key, in three parts.
  s('key-loaf', 'A Crunch',
    'You bite into a market loaf and your tooth meets metal. It is a small brass key with a tag that says 14. The stallholder has seen your face and is now very busy with a tarpaulin.',
    'You finish the loaf around the key and drop both in the compost.',
    [
      c('Keep quiet, keep the key', [
        o(3, 0, 'You chew on the other side and walk away whistling. Somewhere there is a fourteen, and it is yours.', { give: 'key' }),
        o(1, -60, 'The key was holding his cash box shut. He follows you, takes it back, and charges you for the loaf again.'),
      ]),
      c('Demand compensation', [
        o(2, 75, 'You mention your tooth, loudly, near the queue. He pays you to mention it somewhere else.'),
        o(2, 15, 'He offers a second loaf. It has no key in it, which you resent.'),
        o(1, -80, 'He points at the sign: LOAVES SOLD AS SEEN. You have now paid for a sign consultation.'),
      ]),
    ], { unless: ['key', 'map'] }),

  s('key-locker', 'Locker Fourteen',
    'The bus station has a row of lockers that nobody has used since the last timetable. Locker 14 is shut. The attendant is asleep on a stool directly in front of it.',
    'The 6:40 arrives, the attendant wakes, and the moment has passed.',
    [
      c('Reach around him', [
        o(3, 15, 'Inside is a biscuit tin, and inside that is a map with one X. He murmurs "not the X" and sleeps on.', { give: 'map', take: 'key' }),
        o(2, -55, 'He wakes with your arm under his chin and screams. There is a fine for startling staff.'),
      ]),
      c('Wake him politely', [
        o(3, -20, 'There is a locker release fee. There is also a waking fee, which he made up just now and you pay.', { give: 'map', take: 'key' }),
        o(2, 60, 'He thanks you, because he has slept through four shifts. He splits the overtime and forgets the locker entirely.'),
      ]),
      c('Sell him the key', [
        o(3, 75, 'He has wanted into fourteen for nineteen years. He pays in coins from a sock and you never find out.', { take: 'key' }),
        o(1, -25, 'He opens it, looks inside, goes pale and gives the key back. There is a viewing fee, he says, for what he has had to see.'),
      ]),
    ], { needs: 'key' }),

  s('key-orchard', 'The X',
    'The X is under the floor of the old Harbottle bakery, closed since before you were born. The door is unlocked. An old woman inside says she has been expecting whoever had the tin.',
    'She waits one more hour, locks up, and takes the floorboard with her.',
    [
      c('Lift the floorboard', [
        o(3, 170, 'Under it is a coffee can of savings and a recipe card. She says take both, nobody else ever bothered to look.', { take: 'map', give: 'card' }),
        o(1, -90, 'Under it is the plumbing. Under you, shortly afterwards, is more plumbing.'),
      ]),
      c('Ask her about the bakery', [
        o(4, 70, 'She talks until dark about the Saturday buns. Then she writes the recipe on a card, presses it into your hand with your bus fare and then some, and locks up for good.', { take: 'map', give: 'card' }),
        o(1, 25, 'She talks until dark about her knees. It is still a nice evening.'),
      ]),
    ], { needs: 'map' }),

  s('card-queue', 'Saturday Buns',
    'You made the Harbottle buns once, with the window open. There are now thirty people on your path. One of them has brought a folding chair.',
    'You pretend not to be in until they leave. The chair stays.',
    [
      c('Sell them from the window', [
        o(3, 150, 'You sell out in eleven minutes. An old man takes one bite, sits down on the kerb and is quiet for a while.'),
        o(1, -40, 'You misread salt for sugar. The queue is very polite about it, on the way to getting their money back.'),
      ]),
      c('Give one to each of them', [
        o(3, 60, 'Nobody will take a free one without leaving something in your shoe by the door. It is a full shoe.'),
        o(1, 15, 'They eat, thank you, and go. Somebody leaves a button.'),
      ]),
    ], { needs: 'card' }),

  // The baker's grudge.
  s('bakery-sample', 'One Per Customer',
    'Dot at the bakery has put out a plate of almond samples with a card: ONE PER CUSTOMER. She has turned to the oven. You have two hands and a large coat.',
    'The plate is empty by the time you decide. Somebody with less to think about got there.',
    [
      c('Take the whole plate', [
        o(2, 130, 'You sell them at the bus stop as artisan. Dot finds the plate later and knows exactly whose coat it was.', { give: 'grudge' }),
        o(2, -70, 'The plate was glued down. You leave with the table, briefly, and pay for the leg.', { give: 'grudge' }),
      ]),
      c('Take one, like a citizen', [
        o(4, 15, 'It is very good. You find a coin on the way out, which you choose to read as approval.'),
        o(1, 50, 'Dot says you are the first one all week to take only one. She gives you a job sweeping.'),
      ]),
    ], { unless: ['grudge'] }),

  s('grudge-window', 'Closed to You',
    'Dot has taped a drawing of you to the bakery door. It is not flattering, and it is very accurate about the ears. Inside, the last cheese rolls are cooling.',
    'The rolls sell out to people with better reputations.',
    [
      c('Apologise properly', [
        o(3, -30, 'You apologise and pay for the almonds. She takes the drawing down and keeps it in a drawer.', { take: 'grudge' }),
        o(1, 70, 'She had been waiting for this. You cry a bit, she cries a bit, and she overpays you to fix her shelf.', { take: 'grudge' }),
      ]),
      c('Send in a small child', [
        o(2, 75, 'Your niece gets the rolls at cost and sells them to you, then to three other people. You are cut in.'),
        o(2, -45, 'Your niece has seen the drawing. She goes over to Dot\'s side and takes your change with her.'),
      ]),
      c('Wear the moustache', [
        o(4, 120, 'Dot serves a distinguished stranger and gives him the trade price. You walk out with a crate.'),
        o(1, -60, 'The moustache is in the drawing. She has thought further ahead than you.', { take: 'moustache' }),
      ], { needs: 'moustache' }),
    ], { needs: 'grudge' }),

  // Kevin.
  s('starter-smuggle', 'The Jar at the Border',
    'A man at the county show wants his sourdough starter taken past the judges. "He is called Kevin," he says, and he will not say why Kevin was disqualified. The jar is warm and seems to be breathing.',
    'The man puts Kevin back under his hat and tries somebody else.',
    [
      c('Hide Kevin in your hat', [
        o(3, 170, 'You walk past three judges with Kevin rising gently on your head. The man pays up and never looks you in the eye again.'),
        o(2, -80, 'Kevin rises. Your hat goes up like a lift and a judge watches it the whole way.'),
        o(1, 25, 'You get through, but the man has gone. Kevin is yours now.', { give: 'starter' }),
      ]),
      c('Declare Kevin at the desk', [
        o(3, 30, 'The desk gives you a form and a small finder\'s fee. Kevin gets a sticker.'),
        o(1, 0, 'The man has fled and the desk will not take him. You are a parent.', { give: 'starter' }),
      ]),
    ], { unless: ['starter'] }),

  s('starter-hungry', '3 a.m.',
    'Kevin has pushed the lid off his jar and is making his way across the counter. He is heading for the drawer where you keep your money. He has no eyes, but he is very clearly heading.',
    'By morning he has stopped on his own, on top of the toaster, looking pleased.',
    [
      c('Feed him flour', [
        o(3, 35, 'He settles. In the morning there is a coin on top of him, and you decide not to ask.'),
        o(1, -35, 'He wants the expensive flour. He will not move until you go out and get it.'),
      ]),
      c('Sell half of him', [
        o(3, 140, 'People at the market pay well for a piece of a warm and determined thing. Kevin does not seem to miss it.'),
        o(2, -50, 'The buyer brings him back at dawn, frightened, and wants a refund and something for the window.'),
      ]),
      c('Enter him in the show', [
        o(2, 265, 'Best in Show, Living Exhibits. The disqualification man watches from behind a marquee, weeping.'),
        o(3, -60, 'He eats the rosette, the tablecloth and most of a Victoria sponge. You are billed for the sponge.'),
      ]),
    ], { needs: 'starter' }),

  // The aux cord.
  s('aux-theft', 'The Third Sad Song',
    'At the village hall do, a man called Gavin has had the aux cord for two hours. He has just started a nine minute song about a lighthouse. The cord hangs within reach.',
    'The lighthouse song ends. Gavin plays it again.',
    [
      c('Take the cord', [
        o(3, 95, 'The hall goes silent, then bursts into applause. A hat goes round.', { give: 'aux' }),
        o(2, -40, 'It was plugged into the tea urn as well, somehow. You pay for the fuse.', { give: 'aux' }),
      ]),
      c('Ask Gavin nicely', [
        o(3, 20, 'Gavin agrees, after this one. He pays you to hold his drink for the other eight minutes.'),
        o(1, -25, 'He explains the lighthouse. You buy him a squash to make it stop.'),
      ]),
    ], { unless: ['aux'] }),

  s('aux-party', 'DJ Wanted',
    'A retirement party has gone quiet and the hostess is looking around in a panic. You still have Gavin\'s cord coiled in your pocket. Gavin is also here.',
    'Somebody starts a slideshow. You were not needed.',
    [
      c('Plug in and take over', [
        o(3, 150, 'Your first song gets a man of eighty onto a table. The hostess tips you in the hallway, twice.'),
        o(2, -55, 'Your phone plays the last thing you heard, which was a video about descaling a kettle. At full volume.'),
      ]),
      c('Rent the cord to Gavin', [
        o(3, 55, 'He pays without haggling. He has missed it terribly.', { take: 'aux' }),
        o(1, -10, 'He pays with a signed photo of a lighthouse. Then he borrows your bus fare.', { take: 'aux' }),
      ]),
      c('Use it as a skipping rope', [
        o(2, 70, 'It is a huge hit with the grandchildren. Their parents pay you to keep going.'),
        o(2, 0, 'You manage four skips. The retiree calls it the best part of the night, and means it kindly.'),
      ]),
    ], { needs: 'aux' }),

  // The goose.
  s('goose-crust', 'The Pond',
    'A goose on the village pond is standing on somebody\'s dropped purse. You have the end of a loaf in your pocket. The goose has already noticed the pocket.',
    'The goose sits down on the purse and settles in for winter.',
    [
      c('Throw the crust and grab', [
        o(3, 110, 'The goose goes one way and you go the other. The owner of the purse cannot thank you enough, but has a go.'),
        o(2, -50, 'The goose ignores the crust and takes your whole pocket. It will remember this as your fault.', { give: 'goose' }),
      ]),
      c('Stare it down', [
        o(1, 205, 'You hold its gaze for six minutes. It steps off the purse, and off a second purse you had not seen.'),
        o(2, -35, 'You blink. It takes your shoelace and your name.', { give: 'goose' }),
      ]),
      c('Fetch the warden', [
        o(3, 15, 'The warden retrieves the purse and buys you a tea out of pity for how long you waited.'),
        o(1, 0, 'The warden is scared of the goose too. You agree to never mention it.'),
      ]),
    ], { unless: ['goose'] }),

  s('goose-return', 'He Found You',
    'The goose is on your doorstep. It has walked a mile and a half, uphill. It is holding one of your socks.',
    'It leaves at dusk, with the sock, and every intention of coming back.',
    [
      c('Make peace with a whole loaf', [
        o(3, 25, 'It accepts the loaf, drops the sock and leaves a coin in it. The matter is closed.', { take: 'goose' }),
        o(1, -40, 'It accepts the loaf and keeps the sock. The talks will continue.'),
      ]),
      c('Charge people to see him', [
        o(2, 190, 'THE WALKING GOOSE draws a crowd all afternoon. He bites only the ones who did not pay.'),
        o(2, -75, 'He bites the ones who paid. You give refunds with your good hand.'),
      ]),
    ], { needs: 'goose' }),

  // The moustache.
  s('moustache-find', 'Lost Property',
    'The lost property box at the library holds a magnificent false moustache. The librarian says it has been there since a pantomime. She is looking at it the way people look at a last slice.',
    'The librarian puts it on herself, checks the mirror, and keeps it.',
    [
      c('Claim it as yours', [
        o(3, 0, 'She asks you to describe it. You say "brown, emotional" and she hands it over.', { give: 'moustache' }),
        o(1, -30, 'She asks for proof and you have none. There is a small fee for wasting a librarian.'),
      ]),
      c('Return her overdue books', [
        o(3, 40, 'You find a forgotten bookmark in one, and it is a banknote.'),
        o(1, 60, 'You are the first in years to pay a fine cheerfully. She refunds it double out of confusion.'),
        o(1, -45, 'One book has been in the bath. You both know which bath.'),
      ]),
    ], { unless: ['moustache'] }),

  s('moustache-judge', 'A Distinguished Stranger',
    'The pie contest is short one judge. In your moustache you look like a man who has opinions on crust. A steward is already hurrying over.',
    'They give the chair to a real expert, who is allergic.',
    [
      c('Judge with authority', [
        o(3, 160, 'You say "bold lamination" about a pork pie and everyone nods. There is a fee, and you eat nine pies.', { take: 'moustache' }),
        o(2, -65, 'The moustache falls into pie number four. Its baker would like it paid for.', { take: 'moustache' }),
      ]),
      c('Judge quietly and leave', [
        o(3, 65, 'You write "yes" on every card. The fee is paid at the door and the moustache survives.'),
        o(1, 0, 'You leave before the fee, but with a pie under your hat. It is a fair trade with yourself.'),
      ]),
    ], { needs: 'moustache' }),

  // The tuba.
  s('tuba-borrow', 'Unattended Brass',
    'The town band has gone for chips and left a tuba on a bench. It is very shiny. Nobody is looking, partly because it is hard to look past.',
    'The band comes back, licks its fingers and takes the tuba home.',
    [
      c('Borrow it', [
        o(3, 0, 'You walk home inside it. This is the least subtle thing you have ever done, and it works.', { give: 'tuba' }),
        o(2, -85, 'You make it four metres. Every step makes a noise, and the last one makes a fine.'),
      ]),
      c('Guard it for a fee', [
        o(3, 60, 'The bandleader is touched and pays you in coins and two cold chips.'),
        o(2, 10, 'He did not ask and does not intend to pay. You get one chip.'),
      ]),
      c('Put your hat out and play', [
        o(2, 145, 'You know one note. People pay generously for you to stop, and you hold out for more.'),
        o(2, -30, 'A window opens and a voice shouts "I WORK NIGHTS!" You pay for the window you made him slam.'),
      ]),
    ], { unless: ['tuba'] }),

  s('tuba-problem', 'It Does Not Fit',
    'The tuba is now the largest thing in your home. Nigel, the bandleader, has put up posters. The posters offer a reward and also mention consequences.',
    'You drape a tablecloth over it and call it furniture for one more day.',
    [
      c('Return it in a disguise', [
        o(3, 155, 'You "find" it in a hedge and look astonished. Nigel pays the reward and shakes your hand for a long time.', { take: 'tuba' }),
        o(2, -100, 'Your sandwich is still in it. Nigel knows your sandwiches.', { take: 'tuba' }),
      ]),
      c('Join the band', [
        o(3, 75, 'Nobody can accuse the tuba player of stealing the tuba. You get a jacket and a share of the fete money.', { take: 'tuba' }),
        o(1, -30, 'There are subscriptions. There is also a uniform deposit.', { take: 'tuba' }),
      ]),
    ], { needs: 'tuba' }),

  // The allotment favour.
  s('marrow-guard', 'The Prize Marrow',
    'Brenda, who chairs the allotments, has a marrow as long as a canoe and enemies to match. She wants it guarded overnight. She hands you a whistle and a look.',
    'She guards it herself, with a deck chair and a grudge against you.',
    [
      c('Stay up all night', [
        o(3, 35, 'Nothing happens for eight hours. Brenda pays you and says she owes you one.', { give: 'favour' }),
        o(1, -20, 'You fall asleep and dream about guarding it. A slug got the end.'),
      ]),
      c('Swap it for a balloon', [
        o(2, 200, 'You rent the real marrow to a wedding and have it back by dawn. Nobody notices the balloon.'),
        o(2, -115, 'The balloon leaves at about four in the morning. Brenda watches it go over the post office.'),
      ]),
    ], { unless: ['favour'] }),

  s('favour-called', 'Brenda Remembers',
    'Constable Amis has stopped you with a wheelbarrow of rhubarb that is, technically, not yours. Across the road Brenda is pretending to read a seed catalogue. She owes you one.',
    'The constable gets bored, takes a stick of rhubarb and lets you go.',
    [
      c('Catch Brenda\'s eye', [
        o(4, 85, 'Brenda says she asked you to move it. She pays you for moving it, loudly, so he can hear.', { take: 'favour' }),
        o(1, -15, 'She winks at the constable instead of you. It becomes a different afternoon.', { take: 'favour' }),
      ]),
      c('Save the favour and run', [
        o(1, 300, 'You outrun him with the wheelbarrow and sell the lot to a crumble enthusiast.'),
        o(1, -120, 'Wheelbarrows corner badly. The rhubarb is evidence now, and most of it is in your hair.'),
      ]),
    ], { needs: 'favour' }),

  // One off.
  s('baguette-fake', 'The Counterfeit Baguette',
    'You have painted a length of drainpipe to look like a baguette. It is your best work. A tourist in a straw hat is already reaching for his wallet.',
    'You admire it too long and the tourist buys a real one.',
    [
      c('Sell it to him', [
        o(3, 145, 'He says it is the crustiest thing he has ever held. He is gone before he holds it harder.'),
        o(2, -95, 'He taps it, and it rings. He is a plumber on holiday.'),
      ]),
      c('Sell it as modern art', [
        o(2, 210, 'A woman calls it "a comment on hunger" and pays accordingly. You say you were going through something.'),
        o(3, -25, 'She says it is derivative. You pay for your own stall and go home to think.'),
      ]),
      c('Use it as a drainpipe', [
        o(4, 25, 'It works beautifully. Your neighbour pays you to paint his.'),
        o(1, 0, 'A pigeon pecks it for an hour. You feel this is the only review that matters.'),
      ]),
    ]),

  s('library-shush', 'Silent Reading',
    'The man across the library table is eating crisps one at a time, slowly. The bag is enormous. He goes to the desk and leaves it behind.',
    'He returns and finishes the bag, one by one, looking at you.',
    [
      c('Confiscate the crisps', [
        o(3, 80, 'The other readers pass a hat round in total silence. It is the most grateful silence you have heard.'),
        o(2, -45, 'He comes back mid-crunch. You buy him a new bag, the large one.'),
      ]),
      c('Fold the top over twice', [
        o(3, 35, 'The librarian sees, nods once and slides you a coin. Nobody speaks of it.'),
        o(1, 0, 'The folding is louder than the eating. You are asked to leave with him.'),
      ]),
    ]),

  s('garden-gnome', 'The Gnome',
    'Mr Pettifer\'s garden gnome has been facing your window for a year. Tonight the gate is open. The gnome is still smiling.',
    'You close the curtains. The gnome wins this one.',
    [
      c('Send it on holiday', [
        o(3, 140, 'You post him photos of the gnome at the beach, the pier and a car wash. He pays the ransom laughing and asks for one more at the pier.'),
        o(2, -60, 'The gnome goes off the pier. A replacement costs more than you would think a smile should.'),
      ]),
      c('Turn it to face his window', [
        o(3, 45, 'At breakfast there is a scream and then a knock. He pays you to turn it back.'),
        o(2, 0, 'By morning it faces your window again. He has been asleep all night.'),
      ]),
      c('Give it a tiny scarf', [
        o(1, 20, 'Mr Pettifer finds it and is so touched he brings you soup money.'),
        o(1, 40, 'The scarf starts a trend. You knit three more on commission.'),
      ]),
    ]),

  s('cake-raffle', 'Ticket 88',
    'The raffle prize is a three tier lemon cake. Ticket 88 has just been called and nobody has moved. You are holding ticket 38 and a pen.',
    'Ticket 88 was the library cat\'s. The cake goes to the cat.',
    [
      c('Improve your ticket', [
        o(3, 155, 'The three becomes an eight and you carry the cake past the whole hall. You sell it by the slice behind the bins.'),
        o(2, -75, 'The ink is green and the tickets are not. You buy forty raffle tickets as penance.'),
      ]),
      c('Wait for a redraw', [
        o(3, 10, 'You win a bath salt set from another decade. Somebody buys it off you, for some reason.'),
        o(1, 130, 'They call 38. You have never felt so clean.'),
      ]),
    ]),

  s('vending', 'The Hanging Pretzel',
    'A bag of pretzels is hanging from its coil in the vending machine, paid for by somebody long gone. It sways. You are alone with it.',
    'It falls on its own, to the next person, who does not even look pleased.',
    [
      c('Shake the machine', [
        o(3, 70, 'Pretzels, two chocolate bars and all the change come down at once. You feel chosen.'),
        o(2, -50, 'The machine leans, considers you and rests on your foot until a man with keys arrives.'),
        o(1, 120, 'It pays out like a slot machine for half a minute. You do not have enough pockets.'),
      ]),
      c('Buy the one behind it', [
        o(3, 15, 'Both fall. You sell the spare to someone in a hurry.'),
        o(2, -15, 'Now there are two hanging. You look at them for a while and go home.'),
      ]),
    ]),

  s('duck-race', 'The Duck Race',
    'The charity duck race starts in ten minutes. You have a small fan, some fishing line and duck number six. Number six already leans to the left.',
    'The race happens without you. Six comes last, on its own merits.',
    [
      c('Fit the fan', [
        o(2, 230, 'Six leaves the water twice and wins by a bridge length. The committee calls it a fine athlete.'),
        o(3, -80, 'The fan runs backwards. Six goes upstream past everyone, waving.'),
      ]),
      c('Tow it with the line', [
        o(3, 85, 'You walk very casually along the bank. Third place, with a prize, and only one person stares.'),
        o(2, -35, 'You hook the duck belonging to the man who runs the race.'),
      ]),
      c('Race it honestly', [
        o(4, 10, 'Six gets stuck in some weeds. A child feels sorry for you and shares her winnings.'),
        o(1, 110, 'Every other duck gets stuck in some weeds. Honesty has a very good day.'),
      ]),
    ]),

  s('parking-cone', 'The Cone',
    'A lone traffic cone stands in the road guarding nothing. You have a high visibility vest from a fancy dress. Cars slow down when they see you together.',
    'A real workman collects the cone and nods at your vest as a colleague.',
    [
      c('Charge for parking', [
        o(3, 120, 'You wave eleven cars into a field and nobody asks a thing. The farmer finds out and only wants half.'),
        o(2, -90, 'The first customer is Constable Amis. He pays, then writes you a much larger ticket.'),
      ]),
      c('Take the cone home', [
        o(3, 20, 'A collector of cones exists, lives two doors down and has been watching this one.'),
        o(1, -20, 'The cone was covering a hole. A cyclist finds it, and you buy him a new front wheel.'),
      ]),
    ]),

  s('choir-biscuits', 'Interval',
    'The choir has left its interval biscuits in the vestibule while it holds a very long note. You have until the note ends. It is a big tin.',
    'The note ends and forty singers come through like weather.',
    [
      c('Take the tin', [
        o(3, 130, 'You are out of the door as the altos run out of breath. The biscuits sell by the sleeve.'),
        o(2, -85, 'A tenor has lungs like a barn. He sees you, keeps singing and points until everyone looks.'),
      ]),
      c('Take only the foil ones', [
        o(3, 50, 'A precise crime. They will suspect each other for years.'),
        o(1, -20, 'The foil ones are empty foil, folded back. Someone got here first, and you are charged for their biscuits as well.'),
      ]),
      c('Join in on the note', [
        o(3, 30, 'They take you for a new bass and give you biscuits and your bus fare.'),
        o(1, 0, 'You are flat. You are asked, gently, to be flat outside.'),
      ]),
    ]),

  s('cheese-wheel', 'Downhill',
    'A wheel of cheese has escaped a delivery van and is rolling down Chapel Hill. The driver has not noticed. You are halfway down with your arms free.',
    'It reaches the bottom, crosses the bridge and is never seen again.',
    [
      c('Catch it', [
        o(2, 260, 'You catch it like a goalkeeper. It is a very old, very good cheese, and the reward is per year.'),
        o(3, -70, 'It takes you with it. You both stop in a hedge, and the hedge has an owner.'),
      ]),
      c('Shout for the driver', [
        o(3, 40, 'He reverses, thanks you and gives you a wedge he says fell off.'),
        o(1, 10, 'He shouts "NOT MY CHEESE!" and drives away. Whose cheese it was stays unclear.'),
      ]),
    ]),

  s('seagull-chips', 'The Seagull Offer',
    'A seagull has a whole portion of chips, still wrapped, and no way of opening it. It looks at your hands. You look at its chips.',
    'The seagull gives up on you and drops the chips off the harbour wall.',
    [
      c('Open it and split it', [
        o(3, 30, 'You get the chips it does not want, and a ring that was in the paper.'),
        o(2, -20, 'It takes all the chips and your wooden fork, and you paid for your own vinegar.'),
      ]),
      c('Snatch and run', [
        o(3, 95, 'You are faster than any bird expects. You sell the portion, still hot, to a man on a bench.'),
        o(3, -65, 'He brought friends. You buy chips for eleven gulls until they let you leave.'),
      ]),
    ]),

  s('lawn-night', 'Stripes',
    'Your neighbour is away and has the only perfectly striped lawn on the street. A man at the gate offers money to have it for one night. He has a small tent and a look of deep need.',
    'The man lies on the pavement beside it until morning, for free.',
    [
      c('Rent him the lawn', [
        o(3, 110, 'He leaves at dawn, having touched nothing. He pays extra for the dew.'),
        o(2, -70, 'He is the advance party. There are nine tents by midnight and you pay for returfing.'),
      ]),
      c('Sell him a square metre', [
        o(3, 55, 'You cut it out neatly and fill the hole with a bath mat. It passes.'),
        o(2, -45, 'The bath mat does not pass.'),
      ]),
      c('Refuse, sternly', [
        o(4, 0, 'He understands. You both stand and look at the lawn for a long while.'),
        o(1, 65, 'Your neighbour, on his door camera, sees you defend it. He sends a reward.'),
      ]),
    ]),

  s('jam-label', 'Homemade',
    'You have a crate of shop jam, some gingham and a pencil. The village fete opens in an hour. "Homemade" is a very short word.',
    'You are still thinking about it, spoon in the jar, when the fete packs up.',
    [
      c('Label it homemade', [
        o(3, 140, 'You sell out by noon. A woman asks for your secret and you look into the middle distance.'),
        o(2, -80, 'You left the barcode on one. It goes round the tent hand to hand.'),
      ]),
      c('Label it "home adjacent"', [
        o(3, 45, 'People respect the honesty and pay for the gingham.'),
        o(1, -10, 'People respect the honesty and do not buy the jam.'),
      ]),
    ]),

  s('piano-street', 'Public Piano',
    'The station piano has a sign saying PLEASE ENJOY. Its front panel is loose, and coins have been falling into it for years. You can hear them when the trains go past.',
    'A child plays one song for an hour and you lose your nerve.',
    [
      c('Open the piano', [
        o(2, 215, 'It is nine years of coins, one earring and a note that says well done.'),
        o(3, -60, 'The panel was what held the rest on. You buy the station a new pedal.'),
      ]),
      c('Play and hope they rattle out', [
        o(3, 65, 'You play so hard that three coins and a commuter\'s heart come loose.'),
        o(2, 5, 'Nothing falls but your standing. One person gives you a coin to move on.'),
      ]),
    ]),

  s('museum-spoon', 'The Third Spoon',
    'The town museum has a display of three antique spoons and one visitor, you. The third spoon is exactly the one missing from your drawer. The guard is showing a wasp out.',
    'The wasp comes back in and everybody, including you, leaves.',
    [
      c('Reclaim your spoon', [
        o(2, 230, 'It was yours. There is a label with your great uncle\'s name and years of unpaid display fees.'),
        o(3, -90, 'It is not your spoon. Yours is in the sink, and this one is now slightly bent.'),
      ]),
      c('Donate a fourth spoon', [
        o(3, 35, 'The curator has not had a donation since spring. She pays you in gift shop takings.'),
        o(1, 0, 'They accept it and label it SPOON, MODERN. Your name is spelled wrong underneath.'),
      ]),
    ]),

  s('recipe-spy', 'Through the Hedge',
    'Mrs Albury\'s shortbread has won nine years running. Her kitchen window is open and she is reading out her own recipe to the dog. There is a gap in the hedge your exact width.',
    'She finishes reading, the dog remembers it, and you have nothing.',
    [
      c('Listen and write it down', [
        o(3, 115, 'You sell copies to four rival households, one line each. They have to meet to use it.'),
        o(2, -55, 'She has been reading a false one for listeners. You bake it in front of guests.'),
      ]),
      c('Steal the dog\'s attention', [
        o(3, 60, 'The dog follows you, she follows the dog, and she pays you for finding him.'),
        o(2, -40, 'The dog is loyal. Your trousers are the proof.'),
      ]),
      c('Knock and just ask', [
        o(3, 20, 'She refuses, but pays you to carry her shopping while you are standing there.'),
        o(1, 80, 'Nobody has ever asked. She tells you everything and buys your first batch out of nerves.'),
      ]),
    ]),

  s('wedding-guest', 'Plus One',
    'A wedding marquee is open on the green and the buffet faces outward. You are wearing your second best shirt. A card on the table says Cousin Martin, and there is no Cousin Martin.',
    'Cousin Martin turns up. He also is not Cousin Martin.',
    [
      c('Be Cousin Martin', [
        o(3, 170, 'You give a short, moving speech about a childhood canoe. An aunt slips you an envelope for the flight home.'),
        o(2, -100, 'Cousin Martin owes money to most of the groom\'s side. They are thrilled to see you.'),
      ]),
      c('Be a waiter', [
        o(3, 50, 'You carry things for two hours and leave with tips and a tray of sausage rolls.'),
        o(1, -30, 'You carry one thing for two seconds. It was the cake stand.'),
      ]),
    ]),

  s('snow-shovel', 'A Fresh Fall',
    'It has snowed and you own the only shovel on the street. Everyone is asleep. You could clear drives, or you could think bigger.',
    'It melts while you are thinking bigger.',
    [
      c('Clear drives for pay', [
        o(3, 50, 'Honest work, sore back. One man pays in a jar of coins older than you.'),
        o(1, 25, 'You do a whole drive for the wrong house. They give you cocoa and something for your trouble.'),
      ]),
      c('Put the snow back at night', [
        o(3, 155, 'You clear them all again in the morning. Nobody questions the drifts, which are very shovel shaped.'),
        o(2, -85, 'Mr Pettifer has a camera. You refund the street while he narrates.'),
      ]),
    ]),

  s('quiz-night', 'Round Six',
    'The village hall quiz is down to round six, which is bread. The quizmaster has left the answer sheet face up by the crisps. Your team is called The Crusts and is last.',
    'He picks up the sheet. Your team remains itself.',
    [
      c('Read the sheet', [
        o(3, 130, 'You get ten out of ten, then deliberately miss one so it looks human. The pot is yours.'),
        o(2, -60, 'That was last week\'s sheet. You answer "focaccia" with total confidence to a question about canals.'),
      ]),
      c('Sell the sheet to table four', [
        o(2, 165, 'Table four pays cash and asks no questions, including the ones on the sheet.'),
        o(3, -40, 'Table four is the quizmaster\'s family.'),
      ]),
      c('Actually know about bread', [
        o(3, 40, 'Seven out of ten, on merit. You win a voucher and a strange feeling.'),
        o(1, 5, 'You argue about what counts as a roll until the caretaker turns the lights off.'),
      ]),
    ]),

  s('delivery-box', 'Not Your Parcel',
    'A box has arrived for the previous tenant. It is heavy, it ticks gently, and the label says FRAGILE OVEN TIMERS. You have no oven timer.',
    'The courier comes back for it and you never know.',
    [
      c('Open it', [
        o(3, 85, 'Sixty timers, all good. You sell them door to door and they all go off at once somewhere behind you.'),
        o(2, -30, 'It is one very large timer. It goes off, and the previous tenant arrives as if summoned, wanting it gift wrapped at your cost.'),
      ]),
      c('Send it on', [
        o(3, 25, 'The previous tenant sends a thank you note with a little something folded inside.'),
        o(1, -15, 'You pay the postage. A week later it comes back, still ticking, with more postage to pay.'),
      ]),
    ]),

  s('scarecrow', 'The Better Coat',
    'A scarecrow in Low Field is wearing a much better coat than yours. There is something square in the inside pocket. The crows are watching to see what kind of person you are.',
    'A crow takes the square thing and flies off smugly.',
    [
      c('Swap coats', [
        o(3, 105, 'The square thing is a tin of emergency cash. The scarecrow looks fine in yours.'),
        o(2, -35, 'The pocket is full of farmer\'s receipts, and the farmer is full of questions.'),
      ]),
      c('Take the scarecrow\'s job', [
        o(3, 45, 'You stand very still all afternoon and get paid by a farmer who does not look closely.'),
        o(2, -25, 'A crow sits on your head for four hours and takes your earring.'),
      ]),
    ]),

  s('ice-cream-van', 'The Jingle',
    'The ice cream van has broken down and its driver has gone for help. The jingle button is right there. The queue has not noticed he left.',
    'He returns with a spanner and a suspicious nature.',
    [
      c('Serve the queue', [
        o(3, 150, 'You invent a flavour called Plenty and charge double for it. It is vanilla, and they love it.'),
        o(2, -55, 'You cannot work the machine. It does not stop until you are a shape.'),
      ]),
      c('Press the jingle', [
        o(2, 45, 'Children arrive from two villages. You charge them to press it themselves.'),
        o(2, -20, 'It sticks. You pay a man to hit it with a shoe.'),
      ]),
      c('Guard the van', [
        o(4, 35, 'He is grateful and gives you a cone and the change from his pocket.'),
        o(1, 0, 'He thinks you were about to nick it. You were, but only a bit.'),
      ]),
    ]),

  s('bread-sculpture', 'Commission',
    'A man wants a life size bust of himself in bread by Friday. He pays on delivery and has a very difficult nose. It is Thursday night.',
    'Friday passes. He commissions someone in cheese.',
    [
      c('Bake it properly', [
        o(3, 160, 'The nose rises perfectly. He weeps, pays and takes it home in the front seat with the belt on.'),
        o(2, -65, 'It proves all night and comes out as three of him. He only likes himself one at a time.'),
      ]),
      c('Glue rolls onto a mannequin', [
        o(2, 320, 'He calls it "the real me" and pays a bonus.'),
        o(3, -75, 'Birds. A great many birds, during the unveiling.'),
      ]),
    ]),

  s('lost-dog-poster', 'Reward Offered',
    'A poster offers a reward for a lost sausage dog called Admiral. You are looking at a sausage dog. He is not called Admiral, to judge by his face.',
    'The real Admiral walks past the poster and into somebody else\'s life.',
    [
      c('Return this one anyway', [
        o(1, 285, 'It is Admiral. He was making the face on purpose.'),
        o(2, -50, 'The owner calls him Admiral and he bites both of you. His actual owner wants a word and a fee.'),
      ]),
      c('Put up your own poster', [
        o(3, 45, 'FOUND, POSSIBLY. The owner turns up with biscuits and a modest thank you.'),
        o(1, 0, 'Nobody calls. You have had a dog for a day and it was lovely.'),
      ]),
    ]),

  s('clocktower', 'Ten Minutes Fast',
    'You have the caretaker\'s ladder and the town clock is unattended. The bakery marks everything half price at five. It is twenty past two.',
    'The caretaker takes his ladder back and the afternoon stays the normal length.',
    [
      c('Move it to five', [
        o(2, 200, 'The whole town goes home early and Dot slashes prices in confusion. You clear the shelves and resell at teatime.'),
        o(3, -95, 'The clock strikes five thirteen times. Everyone comes to look, and looks at you.'),
      ]),
      c('Move it just ten minutes', [
        o(3, 50, 'You are the only one not late for anything. A grateful bus driver owes you, and pays.'),
        o(2, -20, 'You are the only one who believes the new time. You arrive early for nothing and buy an expensive sandwich while you wait.'),
      ]),
    ]),

  s('allotment-night', 'One Strawberry',
    'There is one perfect strawberry on plot nine, under a little glass dome. A sign says DO NOT. The sign does not say what.',
    'A blackbird reads the sign, disagrees and leaves with it.',
    [
      c('Lift the dome', [
        o(2, 210, 'You sell it to a chef for a price nobody should pay for one of anything.'),
        o(3, -60, 'The dome was wired to a bicycle bell. Plot nine arrives in a dressing gown.'),
      ]),
      c('Sell tickets to view it', [
        o(3, 45, 'People queue, look, say "gosh" and pay.'),
        o(1, -5, 'You sell one ticket, to the owner of plot nine.'),
      ]),
    ]),

  s('ghost-kitchen', 'The Night Shift',
    'Something has been washing your dishes at night. Tonight you find the tap running and a tea towel folding itself. It stops when it sees you.',
    'You go back to bed. In the morning the plates are done, resentfully.',
    [
      c('Hire it out', [
        o(2, 225, 'Three cafes pay for the night shift. The tea towel does not ask for a cut.'),
        o(2, -80, 'It breaks a plate in every cafe, one by one, looking at you.'),
      ]),
      c('Leave it a biscuit', [
        o(3, 40, 'The biscuit is gone and there is a coin, washed.'),
        o(1, 70, 'It finds everything you ever lost down the back of the cooker.'),
      ]),
    ]),
];

// Rare. Each one cuts in before the choice can happen, so it has to fit after any story.
const WONDERS = [
  { amount: 1500, text: 'You never get that far. A very old man stops you, says you have his late wife\'s way of standing, and hands you the biscuit tin he has saved for exactly that.' },
  { amount: 1200, text: 'Before you can, a paving stone tips under your foot. Under it is a jar of coins and a note: whoever trips here has suffered enough.' },
  { amount: 900, text: 'Halfway through, a van marked COUNTY LOAF PRIZE pulls up with a giant cheque. They will not say what you won it for and you do not push.' },
  { amount: 800, text: 'It never happens. A bakery you once complimented, in passing, three years ago, has just left you a share of the till.' },
  { amount: 1000, text: 'You pause to tie your shoe. A swan, without any explanation, places a fat purse beside it and leaves.' },
  { amount: 700, text: 'Before anything else can happen, the whole town sings you happy birthday and collects for you. It is not your birthday.' },
];

module.exports = { STORIES, MARKS, WONDERS };
