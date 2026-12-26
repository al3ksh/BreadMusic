// @ts-check
// Everything people say during the newer shifts at the bakery. The rules are in shifts.js.

/** Who is on the phone. */
const CALLERS = [
  'A man whispering from inside a wardrobe',
  'Somebody who is clearly driving, and clearly not looking',
  'A woman arranging a funeral for somebody who keeps interrupting her',
  'A voice that says it is calling from your own cellar',
  'A father of six, or possibly seven',
  'A hostage negotiator, on his lunch break',
  'An old lady who thinks you are her son and is disappointed',
  'Somebody from head office. You do not have a head office',
  'A man on the third day of a two hour hike',
  'A cult leader with a budget',
];

/**
 * How an order starts and how it changes. A and B are amounts like "two bagels", {X} is the plural of the thing being
 * changed, {x} one of it, {n} the new number and {Y} the plural it is compared with.
 */
const PHONE = {
  open: [
    'Good morning. {A} and {B}, please.',
    'Finally, a human. Are you a human? {A} and {B}.',
    'I cannot talk for long, they are upstairs. {A} and {B}.',
    'It is for a wake, so nothing cheerful. {A} and {B}.',
    'Write this down, my battery and my marriage are both on two percent. {A} and {B}.',
  ],
  also: [
    'Also {C}. They are for me. Do not tell the others.',
    'And {C}, for the one nobody invited. He always comes.',
    'And {C}. The dog has had a hard year, he buried three of us.',
    'Oh, and {C}. My therapist says I may have things.',
  ],
  never: [
    'No {X}. A {x} killed my uncle, and it was not even fresh.',
    'Do you have {X}? Do not answer. I promised the doctor, and then I promised the second doctor. None.',
    'And no {X}, whatever my husband says. He is not in a position to say much any more.',
    'Not a single {x}. The jury was very clear about that.',
  ],
  set: [
    'Wait, the {X}. Make it {n}. We found another chair.',
    'Actually, {n} {X}. The will has been read and people are staying.',
    'I said a number of {X}. Forget it. {N}. I panicked.',
    'Hold on. He is showing me fingers. {N} {X}. He has all his fingers, so that is the right number.',
  ],
  cancel: [
    'Forget the {X}. The person they were for has passed. Out of the window. He is fine, but he is not getting any {X}.',
    'No {X} after all. Grandma saw one and started naming names.',
    'Take the {X} off. All of them. It is against our beliefs, since about a minute ago.',
    'Cancel the {X}. We voted. It got ugly.',
  ],
  more: [
    'One more {x}. Somebody has woken up from the coma, and he is hungry.',
    'One extra {x}, to leave on the grave. He would have complained otherwise.',
    'Add one {x}. The hostage would like something too.',
  ],
  less: [
    'One {x} fewer. Grandad will not be needing his.',
    'One {x} fewer. Kevin knows what he did.',
    'Take one {x} away. We have just had a very honest family conversation.',
  ],
  same: [
    'As many {X} as {Y}. Exactly as many. The children count, and then they fight.',
    'The number of {X} should be the same as the {Y}. I will not go through last Christmas again.',
  ],
  // Numbers that mean nothing at all.
  noise: [
    'I have three cats. They get nothing.',
    'I have been married four times, twice to the same coat.',
    'The man here has a knife. Two knives. It is fine, he is the butcher. I think he is the butcher.',
    'I am number four in the queue for a kidney, so do not rush on my account.',
    'My sister was here at two. We do not talk about how she left.',
    'One moment. No, officer. No. One moment.',
  ],
};
const PHONE_END = {
  good: [
    'You read it back. There is a long silence. "You listened," says the voice, and begins to cry.',
    'Every last crumb of it is right. They ask if you are single. They ask if you have both kidneys.',
    'Correct. They hang up without saying thank you, like family.',
    'Perfect. Somewhere a funeral is going to be slightly better than the one before it.',
  ],
  late: [
    'All of it right, and nobody on the line any more. Only breathing. You send it anyway. The breathing says thank you.',
    'Correct, but you took so long that two of the guests are now what the party is about.',
  ],
  bad: [
    'It was {order}. "Close enough," says the voice, in the way people say it in court.',
    'They wanted {order}. They take what you packed, and your full name.',
    'It should have been {order}. The family stops speaking over it. Some of them say it is the best Christmas in years.',
    '{Order}, they said. You heard something else. So did the last baker, and nobody talks about the last baker.',
  ],
};

/** Who stands in the queue. Their pictures are ones the bot has drawn itself, see emojis.js. A line of theirs never says anything about the order they came in. */
const QUEUE = [
  { name: 'the undertaker', emoji: '🕳️', tails: ['I am never in a hurry. You all come to me.', 'You look pale. Here is my card.'] },
  { name: 'the bride', emoji: '💒', tails: ['He can wait at the altar. His last wife made him wait too, and look at her.', 'If I cry, it is the onions. You do not sell onions.'] },
  { name: 'the goose', emoji: '🪿', tails: ['I also run three hedge funds.', 'Honk. That is off the record.'] },
  { name: 'the surgeon', emoji: '✂️', tails: ['And there is a man lying open across the street, so.', 'I would like my scalpel back, by the way. It is in somebody.'] },
  { name: 'the clown', emoji: '🎉', tails: ['I was a judge once. It is the same shoes.', 'The children cried. I charge extra for that.'] },
  { name: 'the ghost', emoji: '🪟', tails: ['I died of the prices.', 'I haunt the place next door, but the bread is worse.'] },
  { name: 'the mayor', emoji: '👑', tails: ['I can say that under oath, I have a man for oaths.', 'Vote for me. The other one bites.'] },
  { name: 'the influencer', emoji: '📣', tails: ['Forty thousand people saw it, and eleven of them are real.', 'I am donating a crumb of this to charity.'] },
  { name: 'the knight', emoji: '⚔️', tails: ['I slew a dragon. It was mostly a dog.', 'I would swear it on my king, but we ate him.'] },
  { name: 'the landlord', emoji: '🗝️', tails: ['The air in here is mine too.', 'I raised the rent while we were standing here.'] },
];
/** {me} is never needed: the claim stands behind the name of whoever makes it. */
const CLAIMS = {
  first: ['I was first.', 'Nobody was here before me.'],
  last: ['I was last.', 'Everybody else was already here when I came in.'],
  notFirst: ['Somebody was here before me.', 'I was not the first one.'],
  notLast: ['Somebody came in after me.', 'I was not the last one.'],
  before: ['I was here before {other}.', '{Other} came in after me.'],
  after: ['{Other} was here before me.', 'I came in after {other}.'],
  behind: ['I came in right behind {other}.', '{Other} held the door, and I was the very next one in.'],
  otherFirst: ['{Other} was first.'],
  otherLast: ['{Other} was last.'],
};
const QUEUE_NO = [
  'A murmur goes through the queue. Somebody takes off an earring.',
  'No. The bakery goes quiet, the way a pub goes quiet.',
  'That is not it. A man who is not even in the queue starts filming.',
];
const QUEUE_END = {
  good: [
    'Right to the last one. {Liar} lied, and is asked to leave. {Liar} says you will hear from a lawyer. The lawyer is also {liar}.',
    'You line them up without raising your voice. {Liar} was lying the whole time, and looks almost relieved.',
    'Correct. {Liar} made it all up, for a roll. People have gone to prison for more and to parliament for less.',
  ],
  bad: [
    'It was {order}. {Liar} was lying, and leaves with the best loaf and your respect.',
    'The right order was {order}. By now nobody remembers what they wanted, only whom they hate.',
    'It went {order}, and {liar} was the liar. The rest of them voted anyway. {Liar} runs the queue now.',
  ],
};

/** Where the bread goes. */
const ADDRESSES = [
  'the funeral home. The icing says CONGRATULATIONS',
  'a hospital ward that is not supposed to exist',
  'a man who has faked his death and still wants the seeded one',
  'the prison, cell 9. The loaf is heavier than it should be, and none of your business',
  'the orphanage. The orphans tip better than the bank',
  'a hermit who asked for contactless',
  'the end of the world party. They paid in advance, so make of that what you will',
  'a divorce. Half the loaf goes to each side, and the dog gets the crust',
  'the retirement home. Hurry, they always ask you to hurry',
];
const BITES = [
  'The goose is through the window before you have changed gear. One loaf is gone. So is a mirror.',
  'It gets in at the back. You hear chewing, and then a small, satisfied burp.',
  'The goose takes a loaf and holds eye contact while it swallows. Something in you will not grow back.',
];
const DELIVERY_END = {
  good: [
    'All three loaves. The goose watches you leave and writes something down.',
    'Delivered, whole and warm. In the mirror the goose gets smaller, but not small enough.',
    'Every loaf arrives. The customer signs with a name that is not on the door, and you did not see any of it.',
  ],
  bitten: [
    'Two loaves out of three. You blame the goose. The customer nods. Everybody here has lost somebody to that goose.',
    'It is a loaf short. "Goose?" they ask. You cannot speak. They hold you for a while.',
  ],
  poor: [
    'You hand over one loaf and a lot of feathers. They pay for the loaf. The feathers are evidence now.',
    'One loaf left, with a bite in it. You say it is artisanal. They pay artisanal money, which is late.',
  ],
  eaten: [
    'No loaves left. The goose is driving now. It drops you off at home and keeps the van.',
    'It has eaten everything, including the invoice. In a way, that is the most professional delivery this week.',
  ],
  cold: [
    'The tank is empty and so is the street. You eat the bread in the dark, and the goose sits down next to you. Neither of you mentions it.',
    'Out of petrol. The customer has starved, or that is what the review says.',
  ],
};

/** What goes on a wedding cake, whether or not it should. */
const CAKE_PARTS = [
  'A groom made of sugar',
  'A second, better looking groom',
  'The mother of the bride, in marzipan, judging',
  'The ashes of Uncle Pete, as he requested',
  'A live dove',
  'A dove that was live when it was ordered',
  'The prenup, laminated',
  'An apology in icing, to nobody in particular',
  'A candle for the ex',
  'A tier that is just regret, with raspberries',
  'The bill, in gold leaf',
  'A tiny marzipan lawyer',
  'A photo of the first wedding',
  'A layer the baker calls "structural"',
];
const COUPLES = [
  'He has done this five times. She is a widow, professionally',
  'They met in witness protection and do not know each other\'s names',
  'Two families that hate each other, and one buffet',
  'It is a love match, says the solicitor, twice',
  'The bride is marrying the bank. It was that or the interest',
  'They have been together for nine days, and it shows',
];
const CAKE_END = {
  good: [
    'It stands dead straight. The marriage will not, but that was never your department.',
    'Not a crumb out of line. The bride weeps. The groom weeps. The groom has just seen the bill.',
    'Perfect balance. It is the only thing at this wedding that will still be standing at midnight.',
  ],
  leaning: [
    'It leans a little. So does the priest. In the photos they cancel each other out.',
    'Slightly off. You tell them it is Italian, and charge for the travel.',
  ],
  crooked: [
    'It leans like a man leaving a pub. Someone has to stand next to it all evening, and it is the groom\'s first job as a husband.',
    'The cake points at the emergency exit. Several guests take it as a sign, and one of them is the bride.',
  ],
  fallen: [
    'It goes. Slowly at first, then all over the bride. Her mother has waited thirty years to say what she says next.',
    'The whole thing comes down on the front row. The front row was elderly. The next cake they order is a sad one.',
    'It falls on the groom. The widow looks at the cake, and then at you, and then asks what you are doing next summer.',
  ],
};

/** What went wrong with the bread, says the customer. */
const COMPLAINTS = [
  'This loaf looked at me. All night.',
  'I found a hair in my bread. I am bald. My wife is bald. Explain the hair.',
  'I bought this roll for my husband, and he is still alive.',
  'Your baguette does not fit in my coffin. I measured it lying down.',
  'The bread said "gluten free" and it still cost money.',
  'I ate one of your buns and now my dead brother will not shut up.',
  'My toast landed butter side up. Do you know what that does to a man\'s faith?',
  'There was a finger in it. It was mine, but still.',
];
/** What they are really after, and what people say when they want it. */
const NEEDS = {
  sorry: {
    label: 'Say sorry', emoji: '😢',
    hints: [
      'The bank never said it. My father never said it. The surgeon said "oops".',
      'I do not want money. I want one person in this town to feel bad about something.',
      'You know what they wrote on my brother\'s grave? "Mistakes were made." Whose? WHOSE?',
      'I was in a lift with a bishop once, and even he only nodded.',
      'Eleven years I have waited for somebody to look at the floor and mean it.',
    ],
    right: [
      'You say you are sorry. Their lip trembles. They forgive you, and then the bank, and then, after a while, the surgeon.',
      'You say it properly, looking at the floor. They ask you to say it again, slower, and close their eyes.',
    ],
    wrong: [
      'You say sorry. "So you ADMIT it," they say, and start a new page.',
      'You apologise. They have heard better ones from the man who ran them over.',
    ],
  },
  admire: {
    label: 'Admire them', emoji: '🌟',
    hints: [
      'I put on my good hat for this. Nobody on the bus noticed. Nobody has noticed since 1998.',
      'I used to be a dancer, you know. You would not think so. Go on, say you would not think so.',
      'The mortician said I have wonderful bones. That was the last nice thing anybody said to me.',
      'I practised this complaint in the mirror. I was magnificent. The mirror did not clap.',
      'They called me "that one" at my own birthday.',
    ],
    right: [
      'You tell them nobody has ever complained so beautifully. They blush down to the collar and buy the hat a roll.',
      'You mention the posture. They stand even straighter. Something in their back goes, and it was worth it.',
    ],
    wrong: [
      'You compliment the eyes. One is glass. It turns to look at you first.',
      'You say they look well. "That," they say, "is what they told my husband on the Tuesday."',
    ],
  },
  fight: {
    label: 'Shout back', emoji: '📣',
    hints: [
      'My wife used to shout back. It is very quiet in the house now.',
      'Everybody is so POLITE these days. My own children send me calendar invitations.',
      'I was in the army. Then I was in customer service. I miss the army.',
      'They sent a mediator to my divorce. A MEDIATOR. We had plates ready.',
      'The last man who raised his voice at me got my kidney. The good one.',
    ],
    right: [
      'You bang on the counter and roar. They roar back. It lasts four minutes, and you have both not felt this alive in years.',
      'You call the complaint pathetic. They beam. "FINALLY," they scream, and throw a bun at you, with love.',
    ],
    wrong: [
      'You raise your voice. They go very quiet and take out a small notebook that already has your name in it.',
      'You shout. They cry. The queue looks at you the way people look at a man kicking a hospital.',
    ],
  },
  blame: {
    label: 'Blame somebody', emoji: '👉',
    hints: [
      'Somebody did this. I want a name. I am not even fussy about which name.',
      'The police said "natural causes". There is always a who. Give me a who.',
      'Nine people have shrugged at me today. I am going to need a face to think about at night.',
      'When my house burned down they said it was the wiring. You cannot hate wiring. I have tried.',
      'I have a list at home, and it has got one empty line.',
    ],
    right: [
      'You say it was Kevin. There is no Kevin. They thank you, write it down, and leave to find him.',
      'You nod towards the goose outside. "I KNEW it," they whisper. The goose has no comment, and no alibi.',
    ],
    wrong: [
      'You blame the flour. "The flour," they say, "is my cousin." You did not know that. Nobody could have.',
      'You point at a colleague. They point at you. For a while it is just pointing.',
    ],
  },
};
const COMPLAINT_END = {
  good: [
    'They leave happier than they came, which is against the policy of this bakery.',
    'They hug you. It goes on too long. When it is over your watch is gone, and you feel it was a fair price.',
    'Five stars. "Would complain again." They will. They have your home address now.',
  ],
  half: [
    'They leave halfway satisfied, like most people who leave anywhere.',
    'They say they will be back. It is hard to tell whether that is the good kind or the kind with a lawyer.',
  ],
  bad: [
    'They leave a review. It has chapters. You die at the end of the second one.',
    'They will not be back, they say. They say it from outside, through the letterbox, until closing time.',
    'It goes to court. The judge has eaten here. You settle.',
  ],
};

/** The older shifts, which used to end the same way every time. */
const OLD_ENDS = {
  order: {
    good: [
      'Every bit of it, in the right order: {list}. They leave without a word, which is the highest praise there is.',
      '{List}. All there. They eat it standing up, with their eyes closed, like somebody saying goodbye.',
      '{List}, exactly. "My last baker could do that too," they say, and do not explain the "last".',
    ],
    bad: [
      '{wrong}? It was {list}. They eat it anyway, looking at you.',
      '{wrong}. It was supposed to be {list}. They were allergic to one of those two lists, and now everybody is going to find out which.',
      'You reach for {wrong}. It was {list}. They say it is fine in the voice people use at the scene of an accident.',
    ],
  },
  oven: {
    burnt: [
      'It is black. You sell it as charcoal, by the bag.',
      'It is ash. You put it in a nice jar, and somebody at the back of the queue starts to cry.',
      'The fire brigade knows you by your first name. They have brought butter.',
    ],
    perfect: [
      'Perfect. One more minute and it would have been charcoal.',
      'Golden, singing, perfect. You will never do anything this good again, and somewhere inside you know it.',
      'Perfect. A man smells it from the street and calls his ex. It goes badly, but that is not on the bread.',
    ],
    raw: [
      'You take the dough out again. It is still dough. Somebody buys it as a pillow.',
      'It is raw. You call it "a concept" and charge extra. A man with round glasses pays.',
    ],
    early: [
      'Good bread. It could have had {minutes}, but only the oven knew.',
      'It is pale, like somebody who has seen the accounts. It wanted {minutes}. It sells.',
      'Decent. With {minutes} it could have been somebody. You know that feeling.',
    ],
  },
  till: {
    perfect: [
      'The till adds up to the crumb. Nobody can remember that ever happening.',
      'Not a crumb is missing. The boss counts it three times, and looks a bit hurt.',
      'It all adds up. The tax office sends somebody round, because nothing here ever has.',
    ],
    some: [
      'The till is a little off. It usually is.',
      'Something is missing, but nothing a man would lose a finger over. Not on a first offence.',
    ],
    none: [
      'The till is off by a number you would rather not say.',
      'You have given away more money than the church next door, and with less to show for it.',
    ],
  },
  pack: {
    opinions: [
      'That is not a box of {many}. That is a box of opinions. The driver takes it and says nothing.',
      'The driver looks into the box, then at you, then at a photo of the family, and drives off slowly.',
    ],
    late: [
      'All {count} {many}, and no van. You run after it for two streets with the box over your head.',
      'The box is perfect. The van is gone. So were most of the people it was for, by the time it got there.',
    ],
    surprise: [
      'The van gets its {many}, and a surprise. Somebody will write in about it.',
      'It leaves with everything it wanted and something it did not, like most of us.',
    ],
    perfect: [
      '{count} {many}, not a crumb out of place. The driver nods. Drivers never nod.',
      'Perfect, and in time. The driver says "see you tomorrow", and for a moment you want there to be one.',
    ],
  },
  recipe: {
    failed: [
      'It was {list}. What you made instead has started to hum.',
      'It was {list}. You give yours to the dog. The dog leaves a note.',
      'It was {list}. Grandma turns in her grave, and the people next to her complain about the noise.',
    ],
    quick: [
      '{List}. You got it as if somebody had whispered it to you. The kitchen is a little cold.',
      '{List}, just like that. A chair in the corner is still rocking. You do not own a rocking chair.',
    ],
    solved: [
      '{List}. One bite, and the whole kitchen goes quiet. That is the one.',
      '{List}. That is it. That is the taste that split the family in 1974.',
      '{List}. Grandma took it to the grave, and you took it back. Nobody has to know how you got the shovel.',
    ],
  },
  pantry: {
    gone: [
      '{Who} walks past you with a bag of flour, holds the door for you, and leaves.',
      'You never find them. In the morning there is a thank you card from {who}, and a list of what to buy next time.',
    ],
    quick: [
      '{Who}! You walked straight up to them. They are impressed, and also full.',
      '{Who}! Found at once. They raise what they have for hands and ask for a lawyer.',
    ],
    found: [
      '{Who}! Caught with a mouth full of flour. They ask whether you are hiring.',
      '{Who}! They have a family to feed, they say. The family is behind you.',
    ],
  },
};

module.exports = {
  OLD_ENDS, CALLERS, PHONE, PHONE_END, QUEUE, CLAIMS, QUEUE_NO, QUEUE_END, ADDRESSES, BITES, DELIVERY_END,
  CAKE_PARTS, COUPLES, CAKE_END, COMPLAINTS, NEEDS, COMPLAINT_END,
};
