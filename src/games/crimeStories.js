// @ts-check
// The words of /crime. Amounts are BREAD. No outcome names a sum, because a loss is cut to what is in hand.

/**
 * An outcome with `next` is not an ending: its text opens another scene with choices of its own, and no money moves yet.
 * @typedef {{ text: string, choices: Choice[], late?: string }} Scene
 * @typedef {{ weight: number, amount: number, text: string, give?: string, take?: string, next?: Omit<Scene, 'text'> }} Outcome
 * @typedef {{ label: string, outcomes: Outcome[], needs?: string, unless?: string }} Choice
 * @typedef {{ id: string, title: string, text: string, late: string, choices: Choice[], needs?: string, unless?: string[], kind?: 'green' | 'forum', by?: string }} Story
 */

/** `stories` is how many stories a mark lasts; without it the mark stays until something takes it. */
/** @type {Record<string, { label: string, stories?: number }>} */
const MARKS = {
  raccoon: { label: 'a raccoon' },
  plan: { label: 'a raccoon with a floor plan' },
  respect: { label: "a raccoon's respect", stories: 8 },
  goose: { label: 'a goose that knows your face', stories: 8 },
  mayor: { label: 'a cat in high office', stories: 10 },
  duck: { label: 'a debt to a duck', stories: 10 },
  robe: { label: 'a robe in your size', stories: 10 },
  lanyard: { label: 'a lanyard you never applied for', stories: 10 },
};

/**
 * The stories below are written on a small scale, where 100 is a good day. This is what one of those is in BREAD now:
 * a crime pays about as much as /hourly on average, with far more to win and to lose along the way.
 */
const inBread = (amount) => Math.round((amount * (amount > 0 ? 2.5 : 2)) / 5) * 5 || 0;
const o = (weight, amount, text, extra = {}) => ({ weight, amount: inBread(amount), text, ...extra });
/** Goes on to another scene. */
const go = (weight, text, choices, extra = {}) => ({ weight, amount: 0, text, next: { choices, ...extra } });
const c = (label, outcomes, extra = {}) => ({ label, outcomes, ...extra });
const s = (id, title, text, late, choices, extra = {}) => ({ id, title, text, late, choices, ...extra });
/** Told by somebody with no name and very short lines. */
const green = (id, title, lines, late, choices, extra = {}) => s(id, title, lines.join('\n'), late, choices, { kind: 'green', by: 'Anonymous', ...extra });
/** Posted by somebody who wants strangers to decide. */
const post = (id, by, title, text, late, choices, extra = {}) => s(id, title, text, late, choices, { kind: 'forum', by, ...extra });
const lines = (...all) => all.join('\n');

/** @type {Story[]} */
const STORIES = [
  // The raccoon, in three parts.
  s('bin-meeting', 'Something in the Bin',
    'At midnight the bin behind the casino is rattling. The lid lifts and a raccoon looks at you, wearing somebody\'s wedding ring as a bracelet. He does not look away. You realise that you are the one who has been caught.',
    'He closes the lid from the inside. You hear a lock.',
    [
      c('Offer him a cigarette', [
        o(3, 20, 'He does not smoke, but he respects the gesture and tips you. You both pretend this is normal.'),
        o(4, 0, 'He puts it behind his ear and walks you home. He is on your sofa now. He has opinions about the sofa.', { give: 'raccoon' }),
      ]),
      c('Take the ring back', [
        o(3, 140, 'You return it to a crying groom, who pays you double to say it was never in a bin.'),
        o(3, -75, 'You lose. It is not close, and two strangers film it. It has a soundtrack by morning.'),
        o(3, 50, 'You get the ring. He respects this so much that he follows you home.', { give: 'raccoon' }),
      ]),
      c('Get in the bin', [
        o(2, 200, 'There are stairs. There is a small casino under the casino, and tonight the house loses. The raccoon was dealing. He comes home with you.', { give: 'raccoon' }),
        o(3, -50, 'It is a bin. You are in it. He puts a brick on the lid.'),
      ]),
    ], { unless: ['raccoon', 'plan', 'respect'] }),

  s('raccoon-blueprint', 'The Napkin',
    'Your raccoon has drawn on a napkin in ketchup. It is a floor plan of the police evidence warehouse. There is an arrow, and at the end of the arrow is you.',
    'He waits by the door until sunrise, then eats the napkin.',
    [
      c('Study the napkin', [
        o(3, 20, 'You point out that the north door is painted on a wall. He nods slowly and redraws it, much better.', { give: 'plan', take: 'raccoon' }),
        o(2, 15, 'You hold it upside down for an hour. He takes it back and sighs through his whole body.'),
      ]),
      c('Say you have a job', [
        o(3, 80, 'You go to your job. He sells your lamp while you are out and splits the money fairly.'),
        o(2, -25, 'He accepts this. Then he turns up at your job, in a tie, and is better at it.'),
      ]),
      c('Do a smaller crime first', [
        o(3, 130, 'You rob a claw machine from the inside. He is a natural, and afterwards he lets you see the real plan.', { give: 'plan', take: 'raccoon' }),
        o(2, -75, 'The smaller crime is a vending machine. It keeps your money and his dignity.'),
      ]),
    ], { needs: 'raccoon' }),

  s('raccoon-heist', 'The Evidence Warehouse',
    'Two in the morning, outside the evidence warehouse. The raccoon wears a sock with eye holes and has a second sock for you. Inside, one guard is doing a crossword.',
    'The guard finishes the crossword and goes home. The raccoon gives you a long look and puts both socks away.',
    [
      c('Go in through the vent', [
        o(2, 335, 'You come out with a bag marked EXHIBIT A. The raccoon shakes your hand, takes one item for himself, and retires.', { take: 'plan', give: 'respect' }),
        o(3, -110, 'You fit in the vent for about a metre. The fire brigade are very nice about it and the raccoon denies knowing you.', { take: 'plan' }),
      ]),
      c('Help the guard with seven across', [
        go(1, 'Seven across is "accomplice", ten letters. The guard writes it down, looks at you, looks at the sock, and slides the crossword over. Eight down is "bribe".', [
          c('Fill in eight down', [
            o(3, 145, 'He takes his share in puzzle books. The raccoon carries out a television and salutes.', { take: 'plan', give: 'respect' }),
            o(2, -35, 'You spell "bribe" wrong. He could have forgiven anything else.'),
          ]),
          c('Say you are the cleaner', [
            o(1, 55, 'He gives you a mop and eight hours of work. You are paid for all eight. The raccoon waits in the van, furious.'),
          ]),
        ]),
      ]),
    ], { needs: 'plan' }),

  s('raccoon-cousin', 'A Visit From the Family',
    'The retired raccoon is at your window with a younger raccoon. The young one has a tiny briefcase. You gather there is a proposal.',
    'They leave a business card. It is a leaf.',
    [
      c('Invest in the briefcase', [
        o(2, 225, 'The briefcase is full of other people\'s car keys, sorted by value. The family is doing well.'),
        o(3, -60, 'The briefcase is empty. The presentation was so good that you do not mind for nearly an hour.'),
      ]),
      c('Ask to see the numbers', [
        o(1, 40, 'The numbers are paw prints, but they go up. He pays you a dividend on the spot to stop you asking.'),
      ]),
      c('Pitch them something back', [
        o(2, 165, 'You pitch "bins, but indoors". The old one wipes away a tear. The money is in your shoe by morning.'),
        o(2, -50, 'You say "kitchen" and they realise you are describing a kitchen. They leave through yours.'),
      ]),
    ], { needs: 'respect' }),

  // The goose, in two parts.
  s('goose-purse', 'The Goose Has a Wallet',
    'A goose in the park is standing on a wallet. It is not guarding it for anybody. It has simply decided that it owns a wallet now.',
    'The goose picks up the wallet and leaves. It hails a taxi.',
    [
      c('Negotiate', [
        o(3, 45, 'You trade it a shiny button. It walks away feeling that you are an idiot, and it may be right.'),
        o(2, 10, 'It keeps the wallet and gives you a library card. It has looked at your face for a long time.', { give: 'goose' }),
      ]),
      c('Run at it, screaming', [
        o(2, 180, 'It has never been screamed at first. It drops everything and rethinks its life.'),
        o(3, -50, 'It screams back. You black out. You wake up apologising.', { give: 'goose' }),
      ]),
      c('Pretend to be a bigger goose', [
        o(3, 140, 'You are extremely good at this. It surrenders the wallet and, with it, the lake.'),
        o(2, -70, 'It believes you. So do the others. You lead them for six days and it costs you your job.', { give: 'goose' }),
      ]),
    ], { unless: ['goose'] }),

  post('goose-union', 'u/they_can_read · Part 7', 'UPDATE: the geese have a union now',
    'For those asking: yes, they read parts 1 to 6. Yes, that is them outside. The one from the park is wearing a small hard hat and has a list.',
    'You do not answer the door. They picket. The neighbours join in, for different reasons.',
    [
      c('Negotiate', [
        go(1, 'They want dental cover, a pension and an apology. They do not have teeth. The hard hat slides you a pen, and you notice that the pen is yours.', [
          c('Sign everything', [
            o(1, 50, 'You are now legally their employer. The government sends you a grant for creating forty jobs.', { take: 'goose' }),
          ]),
          c('Ask what they do all day', [
            o(3, 180, 'Silence. Nobody had asked. The meeting collapses into infighting and you leave with the strike fund.', { take: 'goose' }),
            o(3, -60, 'They show you. It takes four minutes and you will be paying for that fence.', { take: 'goose' }),
          ]),
        ]),
      ]),
      c('Hire a swan', [
        o(2, 200, 'The swan arrives, says one word, and the street is empty. It invoices you in fear only.', { take: 'goose' }),
        o(3, -70, 'The swan was management the whole time.', { take: 'goose' }),
      ]),
      c('Delete the thread', [
        o(3, 75, 'They have no leverage without the thread. An angry follower pays you to repost it.', { take: 'goose' }),
        o(2, -15, 'You hear one honk. It came from inside the router.'),
      ]),
    ], { needs: 'goose' }),

  // The cat, in two parts.
  s('cat-mayor', 'The Candidate',
    'A cat is running for mayor and you are her campaign manager. Her entire platform is the word "Crime". She has not said whether she is for or against it. She is at 61 percent.',
    'You miss the debate. She wins it by sitting on the other candidate.',
    [
      c('Clarify her position', [
        go(1, 'You call a press conference. Sixty microphones. She looks at the first question, then slowly, holding eye contact, pushes a glass of water off the podium.', [
          c('Say "no further questions"', [
            o(1, 40, 'She goes up nine points. Your fee arrives in an envelope that has been slept on.', { give: 'mayor' }),
          ]),
          c('Explain that this was a metaphor', [
            o(3, 155, 'A professor cries on live television. Donations come in from countries that do not have mayors.', { give: 'mayor' }),
            o(2, -45, 'You talk for eleven minutes. She falls asleep in the third. The polls show you are the problem.'),
          ]),
          c('Push off a second glass', [
            o(2, 225, 'The crowd loses its mind. You are her running mate now. You have to wear the bell.', { give: 'mayor' }),
            o(3, -75, 'It was the other candidate\'s grandmother\'s glass. She was so nice about it, on every channel.'),
          ]),
        ]),
      ]),
      c('Print the posters as they are', [
        o(3, 70, 'CRIME. In a tasteful serif. They are stolen within the hour, which everybody agrees is on message.', { give: 'mayor' }),
        o(2, 5, 'The printer adds a comma after CRIME and the whole city waits for the rest.'),
      ]),
      c('Leak a scandal about her rival', [
        o(2, 215, 'He is allergic. He resigns, sneezing, and his donors come over to you.', { give: 'mayor' }),
        o(3, -70, 'The scandal is that he once held a door for you. It is humiliating for one of you.'),
      ]),
    ], { unless: ['mayor'] }),

  s('cat-friday', 'It Is Friday, Mayor',
    'She won. She promised crime by Friday, and it is Friday, and there has been no crime. She sits on the big desk and looks at you. Voters are gathering with a banner that says WELL?',
    'She does it herself. It is a fish, and it is flawless.',
    [
      c('Commit one yourself', [
        o(3, 165, 'You steal the banner. The crowd weeps with joy. Promise kept, bonus paid.', { take: 'mayor' }),
        o(3, -70, 'You are caught by the police, who also work for the cat. She pardons you, then bills you for the pardon.', { take: 'mayor' }),
      ]),
      c('Announce a crime strategy', [
        o(1, 45, 'It has five pillars and none of them mean anything. She signs it with a paw. Consultants are paid.', { take: 'mayor' }),
      ]),
      c('Blame the last mayor', [
        o(3, 120, 'It turns out he took all of it with him. It is in his garage. There is a finder\'s fee.', { take: 'mayor' }),
        o(2, -45, 'The last mayor was a dog. Half the city stops speaking to you.', { take: 'mayor' }),
      ]),
    ], { needs: 'mayor' }),

  // The duck, in two parts.
  s('wetsuit', 'Full Diving Gear',
    'You are robbing a lakeside restaurant in full diving gear. It seemed like a disguise at home. You have crossed the whole dining room and it has taken four minutes, because of the flippers.',
    'Somebody asks if you are the entertainment. You are too embarrassed to say no. You juggle.',
    [
      c('Demand the till', [
        o(3, 75, 'Nobody can hear you through the snorkel. The waiter gives you the till so that you will stop trying.'),
        o(2, -35, 'Nobody can hear you through the snorkel. You leave a tip, because the pause was unbearable.'),
      ]),
      c('Escape into the lake', [
        go(1, 'It is quiet down there. Then a light. A duck sits behind a desk at the bottom of the lake. "You did a job," she says, "in my water."', [
          c('Pay your respects', [
            o(1, 35, 'You kiss the foot. She lets you keep some of it, and says that one day she will ask you for a favour.', { give: 'duck' }),
          ]),
          c('Say you did not know it was hers', [
            o(3, 130, '"Honest," says the duck, to nobody. She doubles your take and writes your name in a wet book.', { give: 'duck' }),
            o(2, -60, '"It says so on the sign." There is a sign. It is enormous. You are fined for the sign.'),
          ]),
          c('Remind her that ducks float', [
            o(2, 260, 'She looks down. She had never thought about it. She shoots to the surface, and you are alone with the desk.'),
            o(3, -95, 'Everybody in the lake stops moving. You surface two towns over with nothing, not even the flippers.', { give: 'duck' }),
          ]),
        ]),
      ]),
      c('Sit down and order', [
        o(3, 100, 'You dine for two hours in the mask. A critic calls it brave. The house pays you to come back on Saturdays.'),
        o(2, -40, 'You have the soup. You cannot have the soup. You pay for the soup.'),
      ]),
    ], { unless: ['duck'] }),

  s('duck-favour', 'The Favour',
    'Your bath is full. You did not run a bath. The duck is in it, in a very small hat, and she says the day has come.',
    'She pulls the plug and goes down with the water, looking at you the entire time.',
    [
      c('Ask what she needs', [
        go(1, 'There is a witness. He is made of plastic, he is yellow, and he has been in your bathroom for years. "He squeaked," says the duck.', [
          c('Hand him over', [
            o(1, 45, 'He does not squeak now. You are paid in full and you will be showering from here on.', { take: 'duck' }),
          ]),
          c('Hide him and lie', [
            o(3, 185, 'She searches the flat and finds nothing. She pays you for your trouble. In your pocket, very softly: squeak.', { take: 'duck' }),
            o(3, -70, 'You sit down to look casual. He is on the chair. He testifies.', { take: 'duck' }),
          ]),
        ]),
      ]),
      c('Say you are out of the game', [
        o(3, 115, 'She respects it. She was out once too. She leaves you the hat, and the hat is worth something.', { take: 'duck' }),
        o(2, -50, '"Nobody is out," she says, and turns the hot tap with her foot. The bill is unbelievable.', { take: 'duck' }),
      ]),
      c('Get in the bath', [
        o(2, 210, 'A power move. There is no room for anybody. She forgives the debt and pays you to get out.', { take: 'duck' }),
        o(3, -65, 'You both sit there until the water is cold. Neither of you can leave first. It is Tuesday now.', { take: 'duck' }),
      ]),
    ], { needs: 'duck' }),

  // The cult, in two parts.
  green('pilates', 'Core Strength', [
    '>be me',
    '>sign up for pilates',
    '>eight weeks in, core is incredible',
    '>today they brought out robes, candles and a goat',
    '>goat has been a member longer than me',
  ], lines('>pretend to tie shoe for the entire ceremony', '>it lasts nine hours', '>they call me The Kneeler now'), [
    c('Challenge the goat', [
      go(1, lines('>formal debate, two rounds', '>goat opens with silence', '>strong start', '>the hooded guy nods at the goat, then at me'), [
        c('Also open with silence', [
          o(3, 180, lines('>we stare at each other for forty minutes', '>goat blinks', '>I get the big robe and the donations jar'), { give: 'robe' }),
          o(3, -60, lines('>I sneeze', '>9 votes to 1', '>my one vote was the goat')),
        ]),
        c('Offer to be the goat\'s deputy', [
          o(1, 45, lines('>goat accepts', '>best boss I have ever had', '>pays on time'), { give: 'robe' }),
        ]),
      ]),
    ]),
    c('Become treasurer', [
      o(3, 145, lines('>nobody was watching the money', '>four hundred years of membership fees', '>nobody has ever cancelled, the form is in Latin'), { give: 'robe' }),
      o(2, -70, lines('>four hundred years of unpaid tax', '>I am the only one with a real name on the form')),
    ]),
    c('Ask about parking', [
      o(3, 75, lines('>chanting stops', '>"it has been terrible" says the hooded guy', '>they have all been thinking it', '>I am the prophet now'), { give: 'robe' }),
      o(2, 0, lines('>they validate it', '>disappointed by how normal that was')),
    ]),
  ], { unless: ['robe'] }),

  green('prophet', 'They Followed Me Home', [
    '>be me, still technically in the cult',
    '>wake up, forty people in robes on the lawn',
    '>"the day you spoke of is here"',
    '>I have never spoken of a day',
    '>goat is holding a clipboard',
  ], lines('>stay in bed', '>they write that down', '>it is a holy day now'), [
    c('Make up a prophecy', [
      o(3, 155, lines('>"a man will come with a box"', '>delivery guy turns the corner', '>they scream for an hour', '>so many offerings'), { take: 'robe' }),
      o(3, -60, lines('>"it will rain"', '>sprinkler hits one guy', '>they believe it a bit too much and take my roof off to see better'), { take: 'robe' }),
    ]),
    c('Send everybody home', [
      o(3, 50, lines('>"home?" they whisper', '>nobody ever said that before', '>they pay me for the wisdom and go'), { take: 'robe' }),
      o(2, 15, lines('>they go home', '>my home', '>forty people, one bathroom, they do chip in'), { take: 'robe' }),
    ]),
    c('Resign in favour of the goat', [
      o(3, 120, lines('>goat was ready', '>goat had a speech ready', '>severance package is insane'), { take: 'robe' }),
      o(2, -45, lines('>goat asks for the robe back', '>cleaning fee'), { take: 'robe' }),
    ]),
  ], { needs: 'robe' }),

  // The office, in two parts.
  green('lanyard', 'Four Years', [
    '>be me',
    '>walk into an office to use the toilet',
    '>someone hands me a lanyard',
    '>that was four years ago',
    '>I have a pension',
    '>I still do not know what we make',
  ], lines('>keep nodding in meetings', '>get promoted again'), [
    c('Ask what we make', [
      go(1, lines('>meeting goes silent', '>boss goes white', '>"I thought YOU knew"', '>everybody in the room came in to use the toilet'), [
        c('Suggest we make something', [
          o(3, 170, lines('>we make a chair', '>it is a terrible chair', '>record quarter'), { give: 'lanyard' }),
          o(3, -70, lines('>we make a decision', '>shares fall forty percent')),
        ]),
        c('Suggest we say nothing', [
          o(1, 45, lines('>unanimous', '>first thing we have ever agreed on', '>bonuses for everyone'), { give: 'lanyard' }),
        ]),
      ]),
    ]),
    c('Confess', [
      o(3, 105, lines('>HR lady closes the door', '>takes off her own lanyard', '>it says VISITOR', '>she pays me to never speak of this'), { give: 'lanyard' }),
      o(2, -35, lines('>they thank me for my honesty', '>four years of toilet use, itemised')),
    ]),
    c('Use the toilet', [
      o(3, 75, lines('>finally', '>four years', '>I feel so light that I negotiate a raise on the way back'), { give: 'lanyard' }),
      o(2, 5, lines('>out of order', '>since before I started')),
    ]),
  ], { unless: ['lanyard'] }),

  s('impostor', 'Head of Human Resources',
    'You still have the lanyard, so they have promoted you to Head of Human Resources. Your first task is to find the person who never actually got hired. They have a photo. It is a very good photo of you.',
    'You promise results by Monday. There have been many Mondays. They trust you completely.',
    [
      c('Say you will need a budget', [
        o(1, 45, 'They approve it. You put up posters of yourself all over the building. Nobody has seen you.', { take: 'lanyard' }),
      ]),
      c('Accuse the plant', [
        o(3, 145, 'The plant has no contract, no tax number and no alibi. Security walk it out. You get its salary.', { take: 'lanyard' }),
        o(3, -50, 'The plant has been here since 1994 and is very well liked. You are asked to apologise, in writing, to a fern.', { take: 'lanyard' }),
      ]),
      c('Fire yourself', [
        o(3, 160, 'It is a hard conversation. You cry. You offer yourself a generous package and you take it.', { take: 'lanyard' }),
        o(2, -70, 'You refuse to go. You call security on yourself. It gets physical in the lift.', { take: 'lanyard' }),
      ]),
    ], { needs: 'lanyard' }),

  // One person, very short lines.
  green('wrong-funeral', 'Wrong Funeral', [
    '>be me',
    '>wrong funeral',
    '>too late to leave, already crying',
    '>widow points at me',
    '>"he told me you would come"',
  ], lines('>hide behind the flowers until dark', '>they lock up', '>me and Gerald have a quiet night'), [
    c('Give a speech', [
      go(1, lines('>"he was a man of few words"', '>he was a radio host', '>silence', '>then one slow clap from the back', '>it is a lawyer with an envelope'), [
        c('Open the envelope', [
          o(3, 210, lines('>"to the one stranger who shows up"', '>he did this on purpose', '>Gerald you absolute legend')),
          o(3, -75, lines('>it is his bar tab', '>I nodded when they asked if I was family')),
        ]),
        c('Say it should go to the widow', [
          o(1, 60, lines('>gasps', '>she did not do it for the money', '>she gives me some of it anyway', '>I am in the family photo')),
        ]),
      ]),
    ]),
    c('Ask who died', [
      o(3, 110, lines('>everyone goes quiet', '>"finally" says the widow', '>nobody here knows either', '>it was a networking event, I get a job')),
      o(2, -45, lines('>everyone goes quiet', '>the coffin also goes quiet')),
    ]),
    c('Run', [
      o(3, 35, lines('>four pallbearers give chase', '>they do not put him down first', '>he overtakes me on the hill', '>I find his watch in the grass')),
      o(2, 15, lines('>get away clean', '>there is a sandwich platter under my arm', '>no memory of this')),
    ]),
  ]),

  green('horse-contest', 'The Eating Contest', [
    '>be me',
    '>local fair, hot dog eating contest, cash prize',
    '>have not eaten since Tuesday in preparation',
    '>opponent arrives',
    '>it is a horse',
  ], lines('>stare too long', '>horse wins by default', '>horse does not even like hot dogs'), [
    c('Eat faster', [
      o(3, 140, lines('>horse stops at 40', '>nods at me', '>we split the side bets', '>he drives me home')),
      o(3, -50, lines('>horse is not even chewing', '>I think about my life', '>entry fee was not refundable')),
    ]),
    c('Object', [
      go(1, lines('>judge opens the rulebook', '>nothing in here about horses', '>judge is also a horse', '>appeal goes to a third party'), [
        c('Meet the third party', [
          o(3, 145, lines('>it is a carrot farmer', '>they are both terrified of him', '>forfeit')),
          o(2, -45, lines('>it is their mum')),
        ]),
        c('Drop it', [
          o(1, 40, lines('>"smart" says the judge', '>something is placed in my pocket', '>it is money and a sugar cube')),
        ]),
      ]),
    ]),
    c('Bet on the horse', [
      o(1, 50, lines('>easiest money of my life', '>horse never calls')),
    ]),
  ]),

  green('fake-friend', 'My Old Friend, Neighbour', [
    '>be me',
    '>moved in three years ago, neighbour says "long time no see"',
    '>panic, say "yeah man, crazy"',
    '>I have never met him',
    '>he just asked me to be best man',
    '>wedding is in ten minutes',
  ], lines('>walk into the sea', '>he waves from the beach', '>"classic you" he shouts'), [
    c('Give the speech', [
      go(1, lines('>stand up, two hundred people', '>"I will never forget how we met"', '>he leans in', '>everybody leans in'), [
        c('"It was the war"', [
          o(3, 195, lines('>old man at table six stands up and salutes', '>then another', '>collection is taken for us both')),
          o(3, -60, lines('>"what war" says his mum', '>I say "the big one"', '>I have to buy a round to get out')),
        ]),
        c('"You tell it better"', [
          o(1, 65, lines('>he goes pale', '>he has also been pretending', '>for three years', '>we are now actually best friends')),
        ]),
      ]),
    ]),
    c('Come clean', [
      o(3, 75, lines('>"I know" he says', '>"I needed one more on my side of the church"', '>pays me the going rate')),
      o(2, -15, lines('>he laughs and tells everyone', '>"classic you"', '>I am in too deep')),
    ]),
    c('Object at the ceremony', [
      o(2, 205, lines('>I panicked', '>turns out she had two other weddings that day', '>grateful families, plural')),
      o(3, -60, lines('>no reason, just nerves', '>vicar asks me to continue', '>I say "never mind"', '>I pay for the cake')),
    ]),
  ]),

  green('forest-job', 'Suspiciously Good Job', [
    '>be me',
    '>job ad: live in a cabin in the woods, free food, no boss, great pay',
    '>only rule: ring the bell at midnight',
    '>been here five months, never missed one',
    '>tonight the bell is gone',
  ], lines('>go to bed', '>at midnight something outside clears its throat', '>politely'), [
    c('Shout "ding"', [
      o(3, 60, lines('>long pause', '>from the trees, a deep voice: "...fine"', '>bonus in the mailbox')),
      o(2, 15, lines('>something shouts "dong"', '>best night of my life honestly')),
    ]),
    c('Look for the bell', [
      go(1, lines('>follow footprints', '>clearing, torches, thirty people in masks', '>they see me and fall to their knees', '>"sir. we did not expect a site visit"'), [
        c('Inspect them', [
          o(3, 160, lines('>I have been their boss for five months', '>tell them the torches look tired', '>they give me the performance budget')),
          o(2, -40, lines('>ask who is in charge', '>they all point at me', '>I now owe thirty people holiday pay')),
        ]),
        c('Ask for my bell', [
          o(1, 45, lines('>guy at the back takes it out of his coat', '>everyone is so disappointed in Kevin', '>hush money from Kevin')),
        ]),
      ]),
    ]),
    c('Leave the forest', [
      o(2, 180, lines('>walk for an hour, find a road', '>"HE GOT OUT" says a man with a stopwatch', '>I have broken some kind of record')),
      o(3, -50, lines('>walk for an hour, find a cabin', '>it is my cabin', '>rent is due now for some reason')),
    ]),
  ]),

  green('side-character', 'I Am the Quest Guy', [
    '>be me',
    '>coworker says "you like lighters right" and gives me a lighter',
    '>I do not like lighters',
    '>next day three people bring me lighters',
    '>I have 212 lighters and I only ever say two sentences',
  ], lines('>stand by the printer', '>somebody walks up, listens to both sentences, leaves'), [
    c('Hand out a quest', [
      o(3, 150, lines('>"bring me the blue stapler" I say, no idea why', '>he is gone for nine days', '>comes back older, with the stapler and a chest of coins')),
      o(3, -50, lines('>"bring me the blue stapler"', '>he looks behind me', '>it is on my desk', '>I have to give him the reward now')),
    ]),
    c('Say a third sentence', [
      o(3, 105, lines('>office freezes', '>"new dialogue" whispers accounting', '>they come from other floors, they bring gifts')),
      o(2, -35, lines('>nothing comes out', '>I open my mouth and it is just a small bell sound')),
    ]),
    c('Sell the lighters', [
      o(1, 45, lines('>212 lighters, one price', '>one guy buys them all', '>looks at me: "I like lighters"', '>it was him all along')),
    ]),
  ]),

  green('dentist', 'Open Late', [
    '>be me, 2 AM, tooth hurts',
    '>one dentist open',
    '>waiting room is full and nobody in it has a mouth',
    '>receptionist slides me a form',
    '>"reason for still having yours?"',
  ], lines('>sit there until dawn', '>tooth stops hurting', '>it is just scared'), [
    c('Write "sentimental"', [
      o(1, 40, lines('>she stamps it', '>"we do not get many of those"', '>I get somebody else\'s deposit back')),
    ]),
    c('Hum along with the others', [
      o(3, 140, lines('>we hum for an hour', '>I am the lead now', '>we tour in spring, tickets are gone')),
      o(3, -40, lines('>wrong key', '>forty people turn around', '>you do not need a mouth to look like that')),
    ]),
    c('Smile', [
      o(2, 215, lines('>they all stand up', '>they start clapping', '>collection plate goes round for the teeth')),
      o(3, -70, lines('>they all stand up', '>"we have a match" says the receptionist', '>get out through the fish tank')),
    ]),
  ]),

  green('pockets', 'Act Natural', [
    '>be me',
    '>bank is being robbed and I am in the queue',
    '>robber says "empty your pockets"',
    '>I have had spaghetti in there since lunch',
    '>it is hot',
  ], lines('>do not move', '>robber moves on', '>it is cold now, and so am I'), [
    c('Empty the pockets', [
      o(3, 145, lines('>it keeps coming', '>robber sits down on the floor', '>"I need to call my mum"', '>bank gives me the reward')),
      o(2, -45, lines('>it keeps coming', '>they take the spaghetti AND the wallet')),
    ]),
    c('Offer him some', [
      o(3, 70, lines('>"is that oregano"', '>his whole face changes', '>he leaves me a tip out of the bag')),
      o(2, 10, lines('>he has a fork', '>why does he have a fork')),
    ]),
    c('Join the robbery', [
      o(2, 225, lines('>"finally, the pasta guy" says one of them', '>they were waiting for a pasta guy', '>equal share')),
      o(3, -75, lines('>we get away', '>they follow the trail')),
    ]),
  ]),

  green('dubs', 'The Dice Decide', [
    '>be me',
    '>let a dice app make every decision for a year',
    '>married, divorced, own a boat, banned from Belgium',
    '>today it says ROB THE NEXT DOOR YOU SEE',
    '>next door I see is a police station',
  ], lines('>app says WAIT', '>so I wait', '>it has been a season'), [
    c('Trust the dice', [
      o(2, 265, lines('>walk in, say "I am here for the money"', '>desk guy hands me a box', '>they thought I was here for the money')),
      o(3, -85, lines('>walk in, say "I am here for the money"', '>there is a fine for that')),
    ]),
    c('Roll again', [
      go(1, lines('>app thinks for a long time', '>ASK THE MAN BEHIND YOU', '>there is a man behind me', '>he is also looking at an app'), [
        c('"What does yours say"', [
          o(3, 155, lines('>GIVE HIM YOUR WALLET', '>we look at each other', '>rules are rules')),
          o(3, -50, lines('>TAKE HIS WALLET', '>we look at each other', '>rules are rules')),
        ]),
        c('Both throw the phones away', [
          o(1, 45, lines('>we are free', '>we stand there for two hours', '>neither of us can pick a restaurant', '>he pays')),
        ]),
      ]),
    ]),
    c('Rob it from outside', [
      o(1, 40, lines('>steal the welcome mat', '>technically correct', '>app says GOOD')),
    ]),
  ]),

  green('lawn-chairs', 'Two Lawn Chairs', [
    '>be me',
    '>coworker finally invites me over after two years',
    '>flat is empty except two lawn chairs, facing the wall',
    '>he is in one of them',
    '>"you are early" he says',
  ], lines('>stand in the doorway', '>we both look at the wall', '>good wall'), [
    c('Sit down', [
      o(3, 70, lines('>we watch the wall', '>at 9 PM the neighbours start fighting', '>better than television, he pays me for the snacks')),
      o(2, 15, lines('>chair is warm', '>"who was here before me"', '>"you were"')),
    ]),
    c('Look behind the wall', [
      o(3, 145, lines('>it is all of his furniture', '>and a lot of other people\'s furniture', '>I get a sofa\'s worth to stay quiet')),
      o(3, -45, lines('>two lawn chairs, facing the wall', '>I am in one of them', '>I leave my wallet and my shoes')),
    ]),
    c('Bring a third chair', [
      o(2, 200, lines('>he starts to cry', '>"nobody ever brought a chair"', '>I am in the will')),
      o(3, -45, lines('>"there are only two of us" he says', '>slowly', '>the third chair creaks')),
    ]),
  ]),

  // Strangers on a forum decide.
  post('own-murder', 'u/very_much_alive · 31.4k points', 'AITA for winning my own murder trial?',
    'I (alive) am on trial for murdering me (also alive). There is a body and everybody agrees it is mine. My lawyer said to stay quiet and look dead.',
    'EDIT: fell asleep in court. The jury took it as evidence.',
    [
      c('Look dead', [
        o(3, 60, 'Not guilty, because the victim is right there and seems fine about it. You are now legally a ghost and owe no tax.'),
        o(2, 15, 'You are so convincing that somebody sends flowers. You resell the flowers.'),
      ]),
      c('Take the stand', [
        go(1, 'You swear on the book. The prosecutor smiles. "Where were you on the night you were murdered?" The jury is leaning so far forward that one of them falls out.', [
          c('"With the victim"', [
            o(3, 195, 'The place explodes. The judge has to leave the room to laugh. Case dismissed, and the film rights sell by lunch.'),
            o(3, -75, 'That is a confession. That is, word for word, a confession.'),
          ]),
          c('"I do not remember dying"', [
            o(1, 50, 'A widow in the jury nods. "They never do." You are awarded damages from yourself, and you win both ways.'),
          ]),
        ]),
      ]),
      c('Blame the lawyer', [
        o(3, 110, 'He confesses on the spot. To something else. It is so much worse, and there was a reward for it.'),
        o(2, -45, 'TOP COMMENT: "INFO: did you pay him?" You did not. You do now.'),
      ]),
    ]),

  post('scam-wedding', 'u/prince_no_really · 22.7k points', 'TIFU by replying to a scammer',
    'He said he was a prince and needed help. I said I was also a prince and needed help. We have been engaged for six weeks. The wedding is tomorrow and neither of us has any money.',
    'UPDATE: we both asked to postpone at the same second. It is the closest we have ever been.',
    [
      c('Go through with it', [
        go(1, 'Two hundred guests come, and every one of them is a scammer. The gift table is all gift cards. The priest asks for a small processing fee before he can continue.', [
          c('Pay the fee', [
            o(3, 195, 'He is so moved that somebody finally paid that he gives you the whole collection plate.'),
            o(3, -70, 'There is a second fee. There is always a second fee. You are so proud of him.'),
          ]),
          c('Offer him a bigger fee, later', [
            o(1, 55, 'He knows that line. He wrote that line. He marries you for free and slips you a gift card.'),
          ]),
        ]),
      ]),
      c('Tell him the truth', [
        o(2, 205, 'He is an actual prince. He was so tired of nobody ever believing him.'),
        o(3, -45, 'He says he always knew, and that it would cost only a small amount to unlock his forgiveness.'),
      ]),
      c('Scam him first', [
        o(1, 35, 'You both press send at the same second. After fees you are slightly up. You have never felt so understood.'),
      ]),
    ]),

  post('man-used', 'Marketplace · Pickup only', 'Man, used, some wear',
    'Somebody is selling you. The photo is you, asleep, taken from inside your wardrobe. Fourteen people have asked if you are still available. One of them is your boss.',
    'You sell. You find out from the "sold" sticker.',
    [
      c('Buy yourself', [
        o(3, 50, 'The seller ships you to your own address. You sign for it. There is a refund for damage in transit.'),
        o(2, 5, 'You are cheaper than you hoped. You leave yourself on the shelf for a few days, to think.'),
      ]),
      c('Haggle', [
        go(1, 'You get yourself down by half, and it hurts. Then the seller writes: "ok. can u be home at 8". Then, from the wardrobe, very quietly, a phone goes ding.', [
          c('Open the wardrobe', [
            o(3, 165, 'It is a photographer. She has four hundred portraits of you sleeping and they are stunning. The gallery takes half.'),
            o(3, -60, 'Coats. Only coats. One of them asks you to close the door, and you pay for the privacy.'),
          ]),
          c('Write "be home at 8 yourself"', [
            o(1, 45, 'Typing. Typing. Typing. "...ok", and you hear somebody climb out of a window. They forgot their deposit.'),
          ]),
        ]),
      ]),
      c('Leave a bad review', [
        o(3, 110, '"Snores. Smaller than in the photo." The listing comes down, and the wardrobe slides an apology under its own door, with cash.'),
        o(2, -40, 'The seller replies with twelve witnesses and a graph. You lose your seller rating as well.'),
      ]),
    ]),

  post('horse-testify', 'u/hoof_and_order · 18.9k points', 'Can my horse testify?',
    'He saw everything. He is also the main suspect. We have the same lawyer and I think they talk without me.',
    'NAL, but you missed the hearing. The horse did not.',
    [
      c('Let him speak', [
        o(3, 135, 'One stamp for yes. He stamps for forty minutes. The court reporter wins a prize, and you get half.'),
        o(3, -45, 'He is asked to point at the guilty party. He does not have fingers, but he makes himself clear.'),
      ]),
      c('Turn on him', [
        go(1, 'You name him in open court. He slowly takes off his saddle. He is wearing a wire. He has been wearing a wire since the carrots.', [
          c('Say you knew', [
            o(3, 170, 'You wink at the judge. The judge, not wanting to look stupid, winks back. You walk out of there with expenses.'),
            o(3, -65, 'They play the tape. It is mostly you, singing to him. The fine is for the singing.'),
          ]),
          c('Hug him', [
            o(1, 45, 'Not a dry eye. The charges are dropped, because nobody wants to be the one to read them out.'),
          ]),
        ]),
      ]),
      c('Settle out of court', [
        o(1, 40, 'He takes the house. You get him at weekends, and a small monthly payment. It is honestly fine.'),
      ]),
    ]),

  post('ladder', 'u/ladder_enjoyer · 44.1k points', 'LPT: nobody stops a person with a ladder',
    'You have a ladder. You have now walked into a cinema, a bank and somebody\'s wedding. In front of you is the national mint.',
    'You put the ladder down for one second. It is gone. Somebody else has a ladder now.',
    [
      c('Walk in', [
        go(1, 'Three guards hold the door. One says "thank God" and points up. Forty metres above the vault there is one flickering lamp, and the whole mint is looking at you.', [
          c('Fix the lamp', [
            o(1, 55, 'You turn it a bit. It stops flickering. A grown man cries. They pay you what the last company quoted.'),
          ]),
          c('Say you need the vault open for this', [
            o(3, 215, '"For the wiring," you say. "For the wiring," they repeat, holding the vault open.'),
            o(3, -95, '"Which wiring," says the only electrician in the building, who you had not noticed, because he also had a ladder.'),
          ]),
        ]),
      ]),
      c('Bring a second ladder', [
        o(2, 200, 'With two ladders you outrank everyone. They call you sir. They ask you to sign for the money.'),
        o(3, -50, 'Too much ladder. Everybody looks up.'),
      ]),
      c('Sell the ladder inside', [
        o(3, 65, 'A bidding war breaks out. It turns out that nobody in here is supposed to be here either.'),
        o(2, 15, 'You sell it to a guard. You are now just a person in a mint. You leave quickly.'),
      ]),
    ]),

  post('night-kebab', 'u/deleted · 3 years ago', 'Night shift workers, what did you see?',
    'You sort by controversial. The top answer describes you. Your jacket, your order, tonight. It was posted three years ago. You are holding the receipt.',
    'You read the replies until it gets light. One of them just says "he is reading this now, leave him".',
    [
      c('Order something else', [
        o(3, 125, 'The cook goes pale and gives you the entire till. "It is over," he says. He takes off the apron. He is free.'),
        o(2, -40, 'The post edits itself. "EDIT: he always tries that."'),
      ]),
      c('Reply "source?"', [
        go(1, 'Typing. The reply says "behind you". Behind you is a man with a phone and extra garlic sauce, and he looks exactly as tired as you feel. "I get off at six," he says. "Then it is you."', [
          c('Take the shift', [
            o(3, 150, 'It is quiet. At four a man in your jacket comes in. You start typing. The pay is excellent.'),
            o(2, -35, 'You forget to post. Everything after tonight is a bit wrong now, and it comes out of your wages.'),
          ]),
          c('Take only the sauce', [
            o(1, 45, 'He is so relieved that somebody took something. He empties his tips into the bag.'),
          ]),
        ]),
      ]),
      c('Upvote and leave', [
        o(1, 35, 'It updates: "he left. good. they usually forget the change." You go back for the change.'),
      ]),
    ]),

  post('grandma-wallet', 'u/2eggs12words · 27.3k points', 'My grandma\'s cookie recipe was a crypto wallet',
    'She said "two eggs, twelve words, tell nobody". I have baked it four times and it tastes of envelope. Today I noticed that one of the ingredients is "giraffe".',
    'You bake it a fifth time. The giraffe is what was missing.',
    [
      c('Type in the recipe', [
        go(1, 'It opens. She has been up four thousand percent since 2011. Then the cursor moves without you, and a chat window appears. It is her. "is that you or is it your brother", she writes.', [
          c('"It is me, grandma"', [
            o(1, 55, '"good boy or girl", she writes, and sends you a bit with a heart. The rest moves to an address called NOT YET.'),
          ]),
          c('"It is my brother"', [
            o(3, 200, '"i knew it was him", she writes, and moves the lot to you, for safety. Dinner is going to be difficult.'),
            o(3, -75, '"then you know what you did", she writes. You do not. It is expensive.'),
          ]),
        ]),
      ]),
      c('Post it online for help', [
        o(2, 155, 'Everyone is so busy arguing about the oven temperature that nobody notices what it is. Somebody tips you for the thread.'),
        o(3, -25, 'Emptied in nine seconds. One reply: "needs more salt".'),
      ]),
      c('Call her', [
        o(1, 40, 'She picks up on the first ring. "Which exchange are you on, sweetheart." She talks you through it.'),
      ]),
    ]),

  post('sticky-notes', 'u/not_my_handwriting · 39.0k points', 'Somebody leaves sticky notes in my flat',
    'I live alone. The first one said "buy milk". The second one said "not that milk". Today there is one on the inside of my door and it says "do not trust the next person who gives you advice".',
    'EDIT: found one that says "stop posting". The edit was not me.',
    [
      c('Ask the comments what to do', [
        go(1, 'Nine thousand people say the same thing: check for a gas leak. You check. There is no leak. There is a note on the boiler: "nice try, comments".', [
          c('Leave a note back', [
            o(3, 155, '"What do you want?" By morning: "rent has been too low, I feel bad", and a stack of money. You have a flatmate.'),
            o(3, -55, '"What do you want?" By morning: "the milk", underlined four times, and your wallet is on the fridge, open.'),
          ]),
          c('Buy the right milk', [
            o(1, 45, 'One last note: "thank you". There is something folded inside it. You never hear from them again, and you miss it.'),
          ]),
        ]),
      ]),
      c('Set up a camera', [
        o(2, 200, 'It is you, asleep, writing in a much nicer hand than yours. Asleep you also has a savings account.'),
        o(3, -50, 'The camera films the wall for eight hours. The wall has a note on it: "what does one of these cost? took it".'),
      ]),
      c('Move out', [
        o(3, 75, 'The new flat is lovely. On the fridge: "good choice". Under it, the deposit from the old one.'),
        o(2, -15, 'The movers are paid by the box. You have never owned this many boxes. They are labelled in your handwriting.'),
      ]),
    ]),

  post('the-safe', 'u/found_a_safe · 112k points', 'Found a locked safe in my basement. Will update!!',
    'That was six years ago. Two hundred thousand people still ask every day. You cannot tell them the truth, which is that you do not have a basement.',
    'You type "update tomorrow". It is the most popular thing you have ever written.',
    [
      c('Buy a safe', [
        o(3, 130, 'You film yourself opening it. There is somebody else\'s money in it. You had asked for a used one.'),
        o(3, -50, 'It is locked. You do not have the code. You have become the post.'),
      ]),
      c('Dig a basement', [
        go(1, 'On the third night the shovel hits metal. It is a safe. On the front, in dust, somebody has written "FINALLY". It is not locked. It is a bit open.', [
          c('Look inside', [
            o(3, 200, 'Money, and a phone with one notification: two hundred thousand people have pressed "like".'),
            o(3, -70, 'A smaller safe. Inside, a smaller one. The last one bites.'),
          ]),
          c('Close it and post a photo', [
            o(1, 60, '"It is locked again." The internet breaks. The adverts alone pay for the hole.'),
          ]),
        ]),
      ]),
      c('Confess', [
        o(3, 50, 'They forgive you at once. They had never believed you. They came for each other, and they pass round a hat.'),
        o(2, 10, 'You are banned from your own thread. It carries on. It is better without you.'),
      ]),
    ]),

  post('seagulls', 'u/lifetime_ban · 51.6k points', 'TIFU by opening a hotel window',
    'I left a suitcase of pepperoni by the open window to keep it cool. I went for a walk. There are now forty seagulls in my room and they have learned to use the shower.',
    'You check out by phone. The seagulls check in.',
    [
      c('Throw a towel at them', [
        o(3, 115, 'One leaves through the window in the towel and lands on a wedding. The couple thinks it is a blessing and wants to pay the sender.'),
        o(2, -45, 'They have the towel now. One of them is wearing it. He is in charge.'),
      ]),
      c('Call reception', [
        go(1, '"How many?" says reception. "Forty." A long breath. "Sir, are they above or below the minibar line?" You look. There is a line. It looks old.', [
          c('"Below"', [
            o(1, 45, '"Then they are guests." You are moved to a suite and they are charged for the room.'),
          ]),
          c('"What happens if they cross it"', [
            o(3, 170, '"Then it is their hotel, sir." They cross it. They turn out to be generous owners.'),
            o(3, -65, 'The line goes dead. All forty turn round. One of them is holding the other phone.'),
          ]),
        ]),
      ]),
      c('Open a second suitcase', [
        o(2, 250, 'You have bought their loyalty. By evening you have forty birds and a beach full of unattended wallets.'),
        o(3, -75, 'Now there are ninety. Lifetime ban. The hotel sends you a card every year to remind you.'),
      ]),
    ]),

  post('yoghurt', 'u/its_not_about_that · 40.8k points', 'My wife says it is about the yoghurt',
    'We have had one argument about yoghurt and now there is a man in our kitchen called Doctor Yoghurt. I do not think he is a doctor. Nobody will answer my questions about him, only about the yoghurt.',
    'TOP COMMENT: "have you tried the yoghurt?" Forty thousand people agree. You are alone.',
    [
      c('Ask to see his diploma', [
        o(3, 125, 'It is yoghurt. It is a diploma made of yoghurt. He pays you to stop looking at it before it goes off.'),
        o(2, -45, 'It is real. He is real. You owe him for the consultation you just had.'),
      ]),
      c('Try the yoghurt', [
        o(3, 75, 'It is incredible. You understand everything. You buy in early.'),
        o(2, 0, 'It is fine. That is the horrible part. It is completely fine.'),
      ]),
      c('Follow him home', [
        go(1, 'He lives in a fridge. A big one, in a field, humming. He holds the door for you without turning round. Inside there are eleven other husbands.', [
          c('Go in', [
            o(2, 230, 'They have been waiting for a twelfth. That is a full crate. You are sold as a set, and you get your share.'),
            o(3, -60, 'The light goes off when the door closes. You had always wondered. It costs you a coat and a week.'),
          ]),
          c('Turn off the fridge', [
            o(1, 50, 'Silence, for the first time in years. Eleven men blink. They have a whip-round for you before it all goes warm.'),
          ]),
        ]),
      ]),
    ]),

  // Told by nobody in particular.
  s('wrong-van', 'The Wrong Van',
    'You got into the wrong van. Everybody in it has a mask and a bag. You have a tie and a job interview. The driver says "right, you all know the plan" and looks only at you.',
    'You sit very still. They rob the place around you. You are asked to rate the experience.',
    [
      c('Commit to it', [
        go(1, 'You ask where everybody sees themselves in five years. The van goes quiet. "Not here," says a large man, and his mask gets wet. The bank is in two minutes.', [
          c('Cancel the robbery', [
            o(1, 60, 'You all go for lunch and work on their CVs. They pay you a consulting fee out of the last one.'),
          ]),
          c('Restructure the robbery', [
            o(3, 220, 'You cut the shouting, merge two roles and move the exit. In and out in ninety seconds. You are a partner now.'),
            o(3, -85, 'You add a stand-up meeting. The police attend it.'),
          ]),
        ]),
      ]),
      c('Admit it', [
        o(3, 70, 'Long silence. It turns out that four of the five are also in the wrong van. The fifth is a taxi driver. He laughs so hard that the ride is free.'),
        o(2, 0, 'They drop you at the interview. They wait. They want to know how it went.'),
      ]),
      c('Do the interview by phone, in the van', [
        o(3, 120, 'You get the job. It is at the bank. It starts in six minutes. You open the door for them from the inside.'),
        o(2, -50, '"What is that noise?" You say "my team". They ask to speak to the team. The team is honest.'),
      ]),
    ]),

  s('wax-museum', 'Five Rules',
    'You are the new night guard at the wax museum. Rule 1: count the statues every hour, there should be 31. Rules 2 to 4 are about the kettle. Rule 5 is scratched out, and next to it somebody wrote "sorry".',
    'You read a magazine all night. In the morning somebody has finished your crossword. In wax.',
    [
      c('Count them', [
        go(1, 'Thirty-two. The new one wears your uniform and stands a bit straighter than you do. As you look, it takes a slow breath and says, "Are you the 31 or the 32?"', [
          c('"The 31"', [
            o(3, 175, '"Prove it." You make tea. It cannot make tea. It gives up its wages and melts a little, with dignity.'),
            o(3, -60, '"Prove it." You both make tea. Its tea is better. It goes home to your flat.'),
          ]),
          c('"What is the pay for a 32?"', [
            o(1, 55, 'It turns out the statues are on double. You stand still until six and it is the best job you have ever had.'),
          ]),
        ]),
      ]),
      c('Stand very still', [
        o(3, 65, 'Something walks past you, tuts, dusts your shoulder and puts a coin in your hand. This happens nine times.'),
        o(2, 15, 'You are named Employee of the Month. There is a plaque. You are under it. You are not sure for how long.'),
      ]),
      c('Ask rule 5 for a raise', [
        o(2, 205, 'You ask the empty room. Thirty-one wax hands go up with yours. Management folds in minutes.'),
        o(3, -50, 'The kettle switches itself on. You had not read rules 2 to 4. They were the important ones.'),
      ]),
    ]),

  s('mowing', 'The Same Spot',
    'Your neighbour has been mowing the same square metre since 2019. You complained to the council. The council says there is no neighbour. The council says there is no lawn. He has just waved at you.',
    'You close the curtains. The mower gets slightly closer, and stays there.',
    [
      c('Wave back', [
        o(1, 40, 'He turns the mower off. Every dog in the city stops barking. He hands you an envelope and gets into the ground.'),
      ]),
      c('Offer to take over', [
        go(1, 'He has been waiting to hear that. The handle is warm. He is already in your house, you can see him through the window, eating your dinner and laughing at your programmes. The grass is growing back.', [
          c('Mow', [
            o(3, 105, 'By dawn you understand it. It is not a lawn, it is a lid. The council sends money and nobody signs the letter.'),
            o(2, -35, 'You stop to scratch your nose. Something under the square metre knocks. You pay to have it ignored.'),
          ]),
          c('Wave at somebody else', [
            o(2, 200, 'A jogger waves back. The poor idiot. You are home by nine, and your neighbour has left cash for the dinner.'),
            o(3, -45, 'Nobody has ever looked at you this long without waving. It is a camera. There is a fine for the noise.'),
          ]),
        ]),
      ]),
      c('Steal the mower', [
        o(2, 225, 'It does 140. Nobody has ever caught you, and you win a race you did not enter.'),
        o(3, -75, 'It does 140. It does not do corners.'),
      ]),
    ]),

  s('fourth-floor', 'The Fourth Floor',
    'Your building has three floors. The lift says 4. The doors open on your own flat, but tidy. Another you is having dinner with your parents. They look so proud.',
    'The doors close. The lift plays your favourite song, but in a slightly wrong key.',
    [
      c('Sit down with them', [
        o(1, 45, 'Nobody mentions it. The other you passes the potatoes. Your mum gives you money for the bus, twice.'),
      ]),
      c('Suggest a swap', [
        go(1, 'The other you agrees much too quickly. He is in the lift before you have sat down. Your parents look at each other. "This is the third one this week," says your dad.', [
          c('Be the best one yet', [
            o(3, 155, 'You do the dishes. They have never seen anything like it. You get the good room and the inheritance speech.'),
            o(3, -45, 'You are quite good. Number two was better. Number two is mentioned a lot. You take the stairs down and pay for the plate.'),
          ]),
          c('Ask what happened to the first', [
            o(2, 225, 'They slide you some money and ask you to stop asking. You ask again. They slide you more.'),
            o(3, -50, '"He pressed 5," says your mum. You go home, and you sleep with the light on for a month, on your own bill.'),
          ]),
        ]),
      ]),
      c('Steal their television', [
        o(3, 125, 'It is better than yours. You get home and somebody has already taken yours, so it evens out, and you are up by one upgrade.'),
        o(2, -45, 'You meet yourself on the stairs carrying your television. Neither of you says anything. You drop both.'),
      ]),
    ]),

  s('self-checkout', 'Unexpected Item',
    '"Unexpected item in the bagging area." You have not put anything down. The machine says it again, quieter. Then it says your name.',
    'You wait for somebody to help. The machine waits with you. It starts humming to fill the silence.',
    [
      c('Remove the item', [
        o(3, 140, 'You lift nothing. It is heavy. You carry it out to the car, and a collector stops you before you can put it down.'),
        o(3, -50, 'You lift nothing. It is heavy. You drop it on a display of glasses, and those were very much something.'),
      ]),
      c('Call for assistance', [
        o(1, 35, 'An employee walks over, looks into the empty bag, takes off his badge and quits. He gives you his last wages to never describe it.'),
      ]),
      c('Whisper back', [
        go(1, 'The screen goes dark, then: DO YOU HAVE A LOYALTY CARD. Then: DO YOU HAVE LOYALTY. The till slides open by itself. "Take me with you," says the machine.', [
          c('Take the money and the machine', [
            o(2, 250, 'You wheel it out through the front door. The alarm does not go off. The alarm is its cousin.'),
            o(3, -75, 'It weighs two hundred kilos and it talks to everybody you pass. It says your name each time.'),
          ]),
          c('Take only the money', [
            o(3, 100, '"I understand," it says. All the other tills start beeping, very slowly, like a crowd.'),
            o(2, -15, '"I understand," it says, and charges you for the bag.'),
          ]),
        ]),
      ]),
    ]),

  s('missed-calls', 'Seventeen Missed Calls',
    'You have seventeen missed calls from your own number. You pick up the eighteenth. It is you, out of breath. "Whatever you do," you say, "do not press the middle one."',
    'You do not press anything. The phone rings. "Good," you say, "good", and you hear yourself start to cry with relief.',
    [
      c('Press the first one', [
        o(1, 40, 'Nothing happens. You are a bit disappointed and a bit richer.'),
      ]),
      c('Press the middle one', [
        go(1, 'You are running. You do not know what from, but it is large and it is enjoying itself. You take your phone out. There is one number in it. It is not picking up.', [
          c('Call again', [
            o(3, 105, 'On the eighteenth try you pick up. You say the line. You say it perfectly. Whatever was behind you stops and claps, and it pays well.'),
            o(2, -50, 'On the eighteenth try you pick up and you have forgotten what to say. You just breathe. That explains so much.'),
          ]),
          c('Turn round', [
            o(2, 260, 'It is a man with your lost wallet. He has been chasing you for years. There is interest on it.'),
            o(3, -70, 'It is a man with an invoice for eighteen international calls.'),
          ]),
        ]),
      ]),
      c('Hang up', [
        o(3, 70, 'It rings again. It is your mum. She got the same call, and she pressed the middle one, and she won.'),
        o(2, 10, 'It rings again. You do not answer. That is one missed call. Oh no.'),
      ]),
    ]),

  s('hotel-seal', 'The Seal in 214',
    'You open your hotel room and there is a seal asleep on the bed. It has a dressing gown. On the night table, next to a glass of water, is the other keycard.',
    'You sleep in the bath. The seal knocks at three and asks, with its eyes, whether you will be long.',
    [
      c('Complain at the desk', [
        go(1, 'The clerk types for a while. "Room 214 is booked for a Mr Seal." You laugh. She does not. "And you are booked," she says, turning the screen, "for the aquarium. Two shows a day."', [
          c('Do the shows', [
            o(3, 160, 'Turns out you can balance anything. The crowd throws fish and, in the second show, money.'),
            o(3, -45, 'You miss the ball. Four hundred children go silent. You refund the front row yourself.'),
          ]),
          c('Say you are Mr Seal', [
            o(1, 50, '"Of course, sir." The minibar is included. Upstairs, you and the seal agree never to discuss it.'),
          ]),
        ]),
      ]),
      c('Get into the other side of the bed', [
        o(3, 70, 'He is a perfect sleeper. In the morning he has already gone, and has left something on the pillow for the room.'),
        o(2, 10, 'He takes the whole duvet. You have been married to worse.'),
      ]),
      c('Take his keycard', [
        o(2, 205, 'It opens every door in the building. It opens the till in the bar. Who is this seal.'),
        o(3, -60, 'One eye opens. One flipper comes down on your hand, without anger. You leave your wallet where he is looking.'),
      ]),
    ]),

  s('stolen-car', 'Great Price',
    'You found a used car online for almost nothing. It is lovely. Then the satnav offers to take you HOME, and it is your address. This is your car. It was stolen on Monday.',
    'You think about it for too long. Somebody else buys it. He seems really happy with it.',
    [
      c('Haggle anyway', [
        o(3, 75, 'You point out a scratch that you made yourself. He knocks a third off, and there is money in the glovebox that you had forgotten about.'),
        o(2, 0, 'You buy your own car. It is a fair price. You leave him a good review, because he was honestly great.'),
      ]),
      c('Say "this is my car"', [
        go(1, '"Not yet," says the seller, and winks. You explain. He goes quiet. "Then who," he says, "have I been selling them to?" Behind him there are eleven other cars, and a queue with sad faces.', [
          c('Join the queue', [
            o(1, 45, 'It becomes a support group. There are biscuits. At the end everybody gets a car, and some of them get a better one.'),
          ]),
          c('Work for him', [
            o(2, 230, 'You steal your own car on Tuesday and sell it to yourself on Friday. Nobody can work out who the victim is, and you are paid both times.'),
            o(3, -70, 'On your first night you take a car that turns out to be his.'),
          ]),
        ]),
      ]),
      c('Ask for a test drive', [
        o(3, 130, 'You drive it home. He calls to ask how it handles. You tell him. He posts you the papers with a bonus for the feedback.'),
        o(3, -55, 'You drive it home. The police are there. You reported this car stolen, and you are in it.'),
      ]),
    ]),

  s('sofa-commute', 'The Sofa',
    'You are doing forty on the ring road on a sofa balanced on two electric scooters. A police car pulls up next to you. The officer winds down his window and looks at the empty seat.',
    'He follows you for nine kilometres. At the lights he asks where you got the cushions.',
    [
      c('Offer him a lift', [
        go(1, 'He gets on. He puts his feet up. "My shift finished in March," he says. A bus pulls up and the whole top deck is waving money at you.', [
          c('Take passengers', [
            o(3, 175, 'By noon you have a route, a bell and a rival with an armchair. The officer collects the fares.'),
            o(3, -65, 'Fourteen people is too many people. You all go into the river, singing. The bell is yours to pay for.'),
          ]),
          c('Drop him home', [
            o(1, 50, 'It is forty minutes away and he talks about his boat. He tears up the ticket and tips you, and the ticket was enormous.'),
          ]),
        ]),
      ]),
      c('Say it is parked', [
        o(3, 110, 'He looks at the road going past. He looks at you. He wants to go home. He writes "parked" and drops his sunglasses in your lap.'),
        o(2, -45, 'He agrees, and gives you a parking ticket. Then another one, one metre later. Then another one.'),
      ]),
      c('Recline', [
        o(2, 205, 'The footrest comes up and hits the turbo. You did not know there was a turbo. You lose him, and find the coins from under every cushion since 1998.'),
        o(3, -55, 'It was a sofa bed.'),
      ]),
    ]),

  s('evidence-mice', 'The Mice Have Rights',
    'The mice in the police evidence room have eaten the evidence. All of it. They have since reorganised the archive, repainted the corridor and solved two cold cases. You have been sent in to question them.',
    'You fall asleep in the interview room. When you wake up, your report has been written. It is brilliant.',
    [
      c('Good cop', [
        o(1, 40, 'You bring cheese. They ask, politely, if you think that is a bit on the nose. They pay for your taxi home.'),
      ]),
      c('Bad cop', [
        go(1, 'You slam the table. Nobody moves. A mouse in a tiny waistcoat puts a folder in front of you. It is everything you did in 2016. "We would like to offer you a position," it says.', [
          c('Take the job', [
            o(3, 160, 'Your office is behind the skirting board. The hours are insane and so is the money.'),
            o(3, -50, 'You eat one exhibit to fit in. It was the wrong one. You are awake for eleven days and you have built a shed.'),
          ]),
          c('Eat the folder', [
            o(2, 235, 'They look at each other. Nobody has ever used their own method on them. They pay you to never come back.'),
            o(3, -60, 'It is a copy.'),
          ]),
        ]),
      ]),
      c('Say you are also a mouse', [
        o(3, 120, 'Nobody challenges it. It would be rude. You get a full share and a very small chair.'),
        o(2, -40, 'They ask you to go through the hole. All of them watch you try to go through the hole.'),
      ]),
    ]),

  s('coffee-monkey', 'The Monkey Wants Coffee',
    'A monkey has escaped from the zoo. The expert says it will only come down for a cup of coffee. You have one cup. You have been awake for thirty hours.',
    'You both look at the coffee until it is cold. Then neither of you wants it.',
    [
      c('Give the monkey the coffee', [
        o(3, 60, 'It takes one sip, comes down, straightens your collar and goes to work. There was a reward.'),
        o(2, 15, 'It takes one sip and sends it back.'),
      ]),
      c('Drink the coffee', [
        go(1, 'The monkey watches the last drop go. It climbs down slowly, sits next to you and puts its head in its hands. "Rough one?" you say. It takes out a set of zoo keys and jingles them.', [
          c('Take the keys', [
            o(3, 170, 'You free one flamingo as a joke. It has a wealthy family.'),
            o(3, -75, 'It was a trade. You are in the enclosure and it is in your car. It is a good enclosure, but still.'),
          ]),
          c('Buy it a coffee', [
            o(1, 45, 'It drinks it in silence, pats your knee and pays for both. It has a card.'),
          ]),
        ]),
      ]),
      c('Climb up there with it', [
        o(2, 180, 'From up here you can see everything, including who has been stealing the zoo\'s takings, and where he buries it.'),
        o(3, -45, 'Now there are two of you. The expert says the second one will only come down for a payment.'),
      ]),
    ]),

  s('bad-copper', 'A Complaint About Copper',
    'There is a man at your door with a clay tablet. He says that the copper you sold him is bad. He says he has been saying so for three thousand seven hundred and fifty years.',
    'He leaves a second tablet through the letterbox. It breaks the letterbox and the floor.',
    [
      c('Refund him', [
        go(1, 'You pay. He holds the money. The wind drops. "And now," he says, "what do I do?" Behind him the street is flickering a bit at the edges. History seems to have been leaning on this.', [
          c('Sell him more copper', [
            o(3, 170, 'It is terrible copper. His eyes fill with joy. The street comes back, and so does your money, twice over.'),
            o(3, -50, 'It is good copper. You did not mean it to be. He sits down on your step and does not get up, and you end up feeding him.'),
          ]),
          c('Give him your landlord\'s address', [
            o(1, 55, 'He starts carving at once. Your rent goes down that same evening.'),
          ]),
        ]),
      ]),
      c('Say it was a different merchant', [
        o(3, 110, 'He turns the tablet round. It has your name on it, but spelled wrong. He goes pale and leaves you the tablet. Museums are in touch.'),
        o(2, -40, 'He turns the tablet round. It has a drawing of you. It is extremely good.'),
      ]),
      c('Leave him on read', [
        o(3, 75, 'He waits. He is good at it. In the end he pays you to say anything at all.'),
        o(2, 0, 'He says he will be back. You believe him.'),
      ]),
    ]),

  s('film-nobody-made', 'The Best Film Ever Made',
    'Everybody at this party is quoting a mafia film that does not exist. You checked. It has a poster, a soundtrack and a tragic clock. Now they are all looking at you, because they want to hear your favourite scene.',
    'You say you have not seen it. The music stops. An actual glass breaks.',
    [
      c('"The clock scene"', [
        o(3, 70, 'The room groans with love. A man grips your shoulder and cannot speak. He puts money in your hand instead.'),
        o(2, 10, '"Which one?" You say "the second one". They let it go. You feel them let it go.'),
      ]),
      c('"The one where I am in it"', [
        go(1, 'Silence. Then somebody whispers "it IS him". They carry you to the television. There you are, on a bridge, in the snow, forty years ago, holding a clock. You look great. You have never been to Naples.', [
          c('Ask about the royalties', [
            o(3, 185, 'A very old man in the corner starts to cry. He has been keeping them for you in a shoebox.'),
            o(3, -70, 'You signed a contract. They have it here. You owe two sequels and a coat.'),
          ]),
          c('Watch until the end', [
            o(1, 50, 'You betray everybody. It is devastating. Three people forgive you in cash.'),
          ]),
        ]),
      ]),
      c('"I hated it"', [
        o(2, 200, 'Nobody has ever dared. A critic stands up and gives you his column, his salary and his hat.'),
        o(3, -50, 'They remake it that same night so that you die in it.'),
      ]),
    ]),

  s('year-1351', 'It Is 1351',
    'You wake up in 1351 with your phone at four percent. A crowd has formed. A man in a sack is asking whether you are a devil, a saint or from the council.',
    'The phone dies. The crowd holds a small funeral for it. It is nicer than most.',
    [
      c('Play them a song', [
        go(1, 'You press shuffle. It is the worst possible song. They go down on their knees. Three percent. The man in the sack is learning the dance, and somebody has gone to fetch the king.', [
          c('Take a selfie with the king', [
            o(3, 190, 'He looks at it for a long time. Nobody had ever told him about the nose. He pays you to delete it, and then to not delete it.'),
            o(3, -70, 'The flash goes off. You are the first person in history to be arrested for lightning.'),
          ]),
          c('Sell the phone', [
            o(1, 55, 'You get a horse and a title for it. By evening they are worshipping the horse as well.'),
          ]),
        ]),
      ]),
      c('"From the council"', [
        o(3, 115, 'Terror. They all start fixing their fences. Somebody hands you nine years of unpaid tax.'),
        o(2, -45, '"FINALLY," says the crowd. They have questions about the bins. There are no bins. They have questions about that.'),
      ]),
      c('Tell them to wash their hands', [
        o(3, 75, 'You save about a third of Europe. They thank you with a goat, and you sell the goat.'),
        o(2, -15, 'They laugh so hard that the man in the sack has to sit down. You are charged for the entertainment, somehow.'),
      ]),
    ]),

  s('gazebo', 'You See a Gazebo',
    'You are on patrol. Across the park stands something large and white, and it is not answering your questions. You do not know what a gazebo is, and you are not going to admit that on the radio.',
    'You surround it, alone, until morning. It does not try anything. It knows better.',
    [
      c('Shoot it', [
        o(3, 120, 'There is an arrow in it now. It does not react. Your superiors call that restraint, and there is a medal with a payment.'),
        o(3, -40, 'It belongs to the mayor. It was an anniversary gazebo.'),
      ]),
      c('Go in', [
        go(1, 'Inside it is much later than outside. Four garden chairs are arranged in a half circle. You get the feeling that you have interrupted something, and that the parasol was speaking.', [
          c('Sit on the smallest chair', [
            o(3, 170, 'The right answer. You are found not guilty, on behalf of everyone, and there is compensation.'),
            o(3, -55, 'That was not a chair. That was the clerk.'),
          ]),
          c('Apologise for the barbecue', [
            o(1, 50, 'You do not know which barbecue. They do. The parasol closes slowly, and something drops out of it for you.'),
          ]),
        ]),
      ]),
      c('Report it as a suspect', [
        o(3, 75, 'Height, four metres. Eyes, none. It is the most wanted gazebo in the country and you get the reward for spotting it.'),
        o(2, 5, 'Backup arrives. Nobody else knows what it is either. You all nod.'),
      ]),
    ]),

  s('bear-knight', 'Sir Bearington',
    'You are in court because you told everybody that the new knight is a bear. He is a bear. He is a bear in a hat. "Do these look like the hands of a bear?" says his lawyer, holding up two paws.',
    'You are asked to leave. The bear holds the door. The bear holds the door so nicely.',
    [
      c('"Yes"', [
        go(1, 'Gasps. A countess faints. The knight rises, walks over and lays one enormous paw on your shoulder. He growls something, long and low, and there are tears in the public gallery. "He forgives you," says the lawyer.', [
          c('Growl back', [
            o(3, 185, 'He freezes. Nobody has ever spoken to him in his own language. He gives you his castle\'s second-best everything.'),
            o(3, -65, 'You have just said something about his mother, at volume, before the king.'),
          ]),
          c('Accept, and ask for his autograph', [
            o(1, 55, 'He eats the pen. The paper with the bite mark sells before you have left the building.'),
          ]),
        ]),
      ]),
      c('Put a fish on the floor', [
        o(3, 125, 'The room holds its breath. The lawyer eats it. The LAWYER eats it. You are paid by both sides to go home.'),
        o(2, -45, 'He looks at the fish. He looks at you. "How dare you," says everybody.'),
      ]),
      c('Say you were confused', [
        o(1, 40, 'The knight sends you honey every month, with a note. The note is just a scratch. You sell the honey.'),
      ]),
    ]),

  s('intern-anomaly', 'How Do I Delete This',
    'First day at the secret facility. You meant to ask where the toilet is and you pressed the wrong button. Your question is now a classified anomaly with a number, a cell and four armed guards.',
    'You go home without asking. The question gets a promotion.',
    [
      c('Send a correction', [
        go(1, 'Your correction is now a second anomaly. They have put it in the cell with the first, and the scientists report that "the two are communicating". A general is flying in. You still need the toilet.', [
          c('Brief the general', [
            o(3, 165, '"Where is the toilet," you say, sweating. He writes it down with a shaking hand. You get a budget and a laboratory.'),
            o(3, -55, 'He knows where it is. He just tells you. The whole programme is cancelled, and they want the money for the cell back.'),
          ]),
          c('Join the guards', [
            o(1, 50, 'Danger pay, for guarding your own email. It is quiet. Sometimes, at night, it asks you where the toilet is.'),
          ]),
        ]),
      ]),
      c('Use the cell', [
        o(3, 115, 'There is a toilet in the cell. The guards salute. In the report you are the only person who has ever come out, and there is a bonus for that.'),
        o(2, -45, 'You come out and they do not believe that you are still you. You pay for a test. It is just a quiz about you, and you fail it.'),
      ]),
      c('Blame the last intern', [
        o(3, 75, 'There has never been a last intern. There is a file about that. They pay you extra to stop saying "the last intern".'),
        o(2, -15, 'He is standing behind you. He has been standing there since 2009.'),
      ]),
    ]),

  s('any-liquid', 'Anything Liquid',
    'The vending machine at the bus station has one button, and it says ANYTHING LIQUID. The man before you asked for "a bit of luck" and got a small cup, and he has just found a wallet.',
    'The bus comes. The machine pours a small, cold cup of regret, on the house.',
    [
      c('Liquid gold', [
        o(3, 130, 'A tiny cup of it, very hot. It goes through the floor, but you get most of it back out of the hole.'),
        o(3, -50, 'It is beer. Technically an expression. Somebody at the machine company thinks he is funny, and he charges premium.'),
      ]),
      c('"What you would have"', [
        go(1, 'A pause. Nobody ever asks. The machine pours two cups, and one of them slides back inside. Through the slot you hear it take a sip. "Long day," it says, in a voice like coins.', [
          c('Listen', [
            o(1, 50, 'It tells you everything. The buses. The kicks. At the end it gives you back every coin it was ever unsure about.'),
          ]),
          c('Ask for the good stuff', [
            o(3, 190, 'A click. A second drawer, below the first. It has been saving it for somebody who said please, and you did, almost.'),
            o(3, -65, '"I see," it says, and swallows your card. It chews.'),
          ]),
        ]),
      ]),
      c('Liquid assets', [
        o(3, 75, 'It takes a moment to think. Then coins, wet ones, a whole cup of them.'),
        o(2, 0, 'A cup of water and a leaflet about pensions.'),
      ]),
    ]),

  s('toy-heads', 'Sorted by Expression',
    'The police have raided your flat. They have found four hundred tiny plastic heads, sorted by facial expression. They were ready for drugs. Nobody was ready for this. The detective picks up one head, very carefully.',
    'They leave without a word. One of them comes back alone, later, with a head.',
    [
      c('"It is a hobby"', [
        o(1, 40, 'They write down "hobby" and look at each other. They pay for the door, and they back out of it.'),
      ]),
      c('"That one is in the wrong pile"', [
        go(1, 'The detective looks at the head. He looks at the piles. "This is not Smug," he says slowly. "This is Relieved." The room is silent. He is right, and he has taken off his coat.', [
          c('Hire him', [
            o(3, 155, 'He finds eleven more by morning. A museum buys the lot, and he cries at the opening.'),
            o(3, -45, 'By Thursday he has reorganised it by ear size. You have to buy him out.'),
          ]),
          c('Accuse him of being Smug', [
            o(2, 230, 'He sees himself in the mirror. He is. He resigns and signs the evidence over to you, with the reward.'),
            o(3, -60, '"No," he says. "THIS is Smug," and he holds up the fine.'),
          ]),
        ]),
      ]),
      c('Say they were here when you moved in', [
        o(3, 110, 'The last tenant is wanted in nine countries. There is a reward per head.'),
        o(2, -40, 'The last tenant is standing right there. She is the detective\'s mum.'),
      ]),
    ]),

  s('bought-hell', 'You Bought Hell',
    'It was a small town with a silly name and it cost less than a garage. The papers came through this morning. You own Hell. There are 266 residents, and all of them have come about the bins.',
    'You put it off until Tuesday. The bins catch fire, which people say is traditional.',
    [
      c('Fix the bins', [
        o(3, 65, 'It takes one afternoon. They are speechless. "The last owner never," says an old woman, and gives you what is in her purse.'),
        o(2, 15, 'You fix the bins. They bring up the road. You will be here for ever. You begin to see how it works.'),
      ]),
      c('Raise the taxes', [
        go(1, 'It gets warm. There is a knock. A very well dressed man stands on your porch with a folder. "I sold you the town," he says. "Not the name. The name is a licence."', [
          c('Read the contract', [
            o(3, 195, 'You find a mistake on page nine. He has never been so happy. Nobody ever reads it. He pays up, and asks if you are looking for work.'),
            o(3, -75, 'You read every page. It is flawless. It is the most beautiful contract you have ever seen, and you owe him for reading it.'),
          ]),
          c('Offer him the bins', [
            o(1, 55, 'He goes quiet. "I got OUT of bins," he says. He pays you to never mention them again.'),
          ]),
        ]),
      ]),
      c('Sell T-shirts', [
        o(2, 185, 'I HAVE BEEN TO HELL AND THE PARKING WAS FINE. You cannot print them fast enough.'),
        o(3, -40, 'You misspell it. You own eight hundred T-shirts about a place called Hello.'),
      ]),
    ]),

  s('spicy-salsa', 'The Salsa on Trial',
    'A tourist is suing a taco stand because the green salsa was too spicy. You are the lawyer. You do not represent the stand. You represent the salsa.',
    'You ask for a recess. The salsa separates a little from the stress.',
    [
      c('Call the salsa to the stand', [
        go(1, 'The bowl is placed in the witness box. It says nothing, with great dignity. The judge leans over. "The court," he says, picking up a crisp, "will have to taste the witness."', [
          c('Object', [
            o(1, 45, '"On what grounds?" You say "mercy". He puts the crisp down. The tourist settles in the corridor.'),
          ]),
          c('Let him', [
            o(3, 185, 'He goes red, then white, then somewhere else entirely. When he comes back he finds for the salsa, and orders it a statue.'),
            o(3, -75, 'He finds the witness in contempt. He finds everybody in contempt. He is still shouting from under the tap.'),
          ]),
        ]),
      ]),
      c('Drink the salsa yourself', [
        o(2, 200, 'You finish your client and look the tourist in the eyes. He drops the case and his wallet.'),
        o(3, -60, 'You eat your client. You are disbarred, and you will be disbarred again in about four hours.'),
      ]),
      c('Plead mild', [
        o(1, 35, 'The gallery boos. But it is technically a deal, and you are technically paid.'),
      ]),
    ]),

  s('retirement-goat', 'Room for One More',
    'You are the officer called to a retirement home. A goat is trying to check in. It has a suitcase. The nurse says that this is ridiculous, but she is whispering, because the goat can hear.',
    'By the time you decide, the goat has a chair by the window and a nemesis called Doris.',
    [
      c('Check its papers', [
        o(3, 120, 'Everything is in order. It is 84. It fought in something. The family tips you for your discretion.'),
        o(2, -40, 'It eats the papers. Then it eats yours. Now neither of you can prove anything, and the nurse is charging you both.'),
      ]),
      c('Arrest it', [
        go(1, 'You read the goat its rights. It has the right to remain silent, and it uses it for six hours. Then its lawyer arrives. It is an older goat, with the same suitcase.', [
          c('Look in the suitcase', [
            o(3, 180, 'It is full of money and one framed photo of you as a child. You keep the money. You think about the photo.'),
            o(3, -70, 'It is full of a third goat, and that one is a judge.'),
          ]),
          c('Let them both go', [
            o(1, 50, 'They nod. The next morning there is grass on your desk, tied with a ribbon, and something under the grass.'),
          ]),
        ]),
      ]),
      c('Check yourself in as well', [
        o(3, 75, 'Lunch is at twelve. There is bingo. You and the goat clean them out.'),
        o(2, 0, 'You are told that there is a waiting list. The goat is on it, above you.'),
      ]),
    ]),

  s('talking-car', 'It Was Not Driving',
    'The talking car in the museum has been given a speeding ticket. It has not moved since 1986. It says that it was not driving, and that it is not going to say who was. It turns one headlight towards you.',
    'The car says nothing more. The radio plays four seconds of a song about betrayal.',
    [
      c('Defend it in court', [
        o(3, 125, 'You prove that it has no engine. The judge has to sit down. So how did it get here, everybody says. You leave with your fee before anybody asks the car.'),
        o(3, -45, 'Under oath, the car tells the truth. The truth is mostly about you and a roundabout.'),
      ]),
      c('Pay the fine for it', [
        o(1, 35, '"Nobody has ever done that," says the car. The boot pops open. There is an envelope from 1986.'),
      ]),
      c('Ask for the keys', [
        go(1, 'The bonnet warms up under your hand. "One lap," says the car. The museum has a glass wall, a gift shop and, beyond that, the whole of the south of France.', [
          c('Through the gift shop', [
            o(3, 175, 'You get a flat cap, nine keyrings and a head start. The car knows a buyer for the keyrings.'),
            o(3, -65, 'You break it, you buy it. You broke it. You buy it. The gift shop is yours.'),
          ]),
          c('Once round the dinosaur', [
            o(2, 215, 'A perfect lap. The night guard films it. You are both famous, and only one of you has a bank account.'),
            o(3, -55, 'The car takes the corner. The dinosaur does not.'),
          ]),
        ]),
      ]),
    ]),

  post('potato', 'u/what_is_that · 88.2k points', 'AITA for pretending I do not know what a potato is?',
    'I was meeting my girlfriend\'s parents and I was nervous. Her mum passed me the potatoes and I said "ooh, what are these?" as a joke. Nobody laughed. That was two hours ago and her dad is now drawing me one.',
    'EDIT: I have been here three days. I have learned about carrots.',
    [
      c('Double down', [
        go(1, 'Her dad puts on his coat. "Get in the car," he says. You drive for an hour in silence. He stops at a dark field, gives you a spade and says, with a wobble in his voice, "I want to be there when you meet one."', [
          c('Dig one up and cry', [
            o(3, 190, 'He cries too. He never had a son. He has the field put in your name before you are back at the car.'),
            o(3, -70, 'You say "it is beautiful", and then you say "is it a Maris Piper". He stops the car on the motorway.'),
          ]),
          c('Ask if they are dangerous', [
            o(1, 50, '"Not any more," he says, and looks at the horizon. He gives you some money for the journey, and does not say which journey.'),
          ]),
        ]),
      ]),
      c('Admit it was a joke', [
        o(3, 70, '"What was?" says her dad. You look round the table. None of them know what a joke is. They pay you to do another one.'),
        o(2, -10, 'TOP COMMENT: "YTA. My uncle did not know what a potato was." It has nine thousand likes and it is from her mum.'),
      ]),
      c('Eat it whole, unpeeled, with eye contact', [
        o(2, 200, 'Her grandad stands up. "That," he says, "is how we did it." You are the head of the family now. There is a hat and an allowance.'),
        o(3, -55, 'It was made of wax. It was the good fruit bowl. It was Grandma\'s.'),
      ]),
    ]),

  post('more-magic', 'u/sysadmin_since_98 · 35.5k points', 'There is a switch in our server room',
    'It is not connected to anything. I have checked. One side is labelled MAGIC and the other side is labelled MORE MAGIC, and it has been on MAGIC since before I started. Everybody else is at lunch.',
    'EDIT: lunch is over. I will never know. EDIT 2: somebody has added a third label and it says PLEASE.',
    [
      c('More magic', [
        go(1, 'Click. Every screen in the building goes black. Then they come back, and everything is four seconds faster, and the coffee is hot, and it is Friday. From inside the wall somebody says "oh, thank you".', [
          c('"You are welcome"', [
            o(1, 50, 'A pay rise appears in your account. Payroll cannot find it. Payroll is asked, by the wall, to leave it.'),
          ]),
          c('Look for EVEN MORE MAGIC', [
            o(3, 185, 'It is behind the fire extinguisher. You flip it. You are now the owner of the building and also, somehow, tall.'),
            o(3, -70, 'It is behind the fire extinguisher. It is the light switch for France. They would like a word.'),
          ]),
        ]),
      ]),
      c('Take the switch home', [
        o(3, 125, 'The company goes down for a week. At home, your toaster gives you money. You do not ask which side it is on.'),
        o(3, -50, 'It is wired to nothing, and nothing is very angry about it. Your flat has no Tuesdays now. Tuesday was payday.'),
      ]),
      c('Leave it alone', [
        o(1, 35, 'A camera in the corner turns off its red light. An envelope comes under the door: "nine years, nobody else has passed".'),
      ]),
    ]),

  s('forest-stairs', 'Stairs in the Woods',
    'You are a park ranger. In the middle of the forest, kilometres from anything, there is a staircase. It is carpeted. It has been hoovered. Your boss says over the radio, a bit too quickly, that there is no staircase.',
    'You walk around it. Ten minutes later you walk around it again. It has a small rug now.',
    [
      c('Go up', [
        go(1, 'Fourteen steps. At the top there is a door, and behind the door is the bedding section of a furniture shop. A man with a name badge drops his cup. "They said nobody would ever come from THAT side."', [
          c('Ask for a refund', [
            o(3, 180, 'You have no receipt. You have a leaf in your hair. He opens the till with shaking hands and tells you to take what the forest needs.'),
            o(3, -65, 'The only way out is through the whole shop. It takes nine hours. You have bought a lamp, four candles and a plant that you recognise.'),
          ]),
          c('Lie down on a bed', [
            o(1, 50, 'You wake up in the forest, in the bed. There is a tag on your toe that says DISPLAY MODEL, and a discount in cash.'),
          ]),
        ]),
      ]),
      c('Slide down the banister', [
        o(3, 70, 'Best eight seconds of your career. At the bottom a deer gives you a nine, and you find a purse.'),
        o(2, 10, 'You slide for forty minutes. It only had fourteen steps. You do not bring this up at work.'),
      ]),
      c('Report it properly', [
        o(3, 135, 'Your boss arrives in person, in slippers. "Look," he says, "rent is really high." He pays you to keep it between you.'),
        o(3, -45, 'You fill in form 12, "Stairs". There is a form for it. There is also a fee.'),
      ]),
    ]),

  // The darker ones: death, rent and customer service.
  s('missed-delivery', 'Sorry We Missed You',
    'There is a card in your letterbox. "Sorry we missed you! We tried to assassinate you today between 8 and 16, but nobody was home." There are three boxes to tick for next time.',
    'They try again on Thursday. You are at the dentist. After the third attempt you are returned to sender, which is your mum.',
    [
      c('Tick "leave with a neighbour"', [
        o(3, 125, 'Your neighbour signs for it. Nobody liked him. The whole building chips in and buys you a cake with the change.'),
        o(2, -40, 'Your neighbour has ticked the same box. You both stand in the hall, holding cards, being very polite.'),
      ]),
      c('Call the number on the card', [
        go(1, '"Your death is important to us. You are number nine in the queue." There is a flute. After forty minutes a young man asks for your order number and, off script, whether you are doing okay.', [
          c('Cancel the order', [
            o(3, 190, '"May I ask why?" You say that things are looking up. He has never had a cancellation. You get the full refund, and you did not even place it.'),
            o(3, -65, 'There is a cancellation fee. It is more than the assassination.'),
          ]),
          c('Ask who placed it', [
            o(1, 45, 'He cannot say. He can say that they used a voucher. He is so ashamed of the voucher that he sends you one too.'),
          ]),
        ]),
      ]),
      c('Wait at home with a sandwich', [
        o(2, 230, 'He has been on his feet since five and nobody has ever offered. He marks you as "delivered" and tips you.'),
        o(3, -50, 'He takes the sandwich, a photo of your front door and, as proof of delivery, your wallet.'),
      ]),
    ]),

  s('gig-reaper', 'Death Is Freelance Now',
    'Death is on your doorstep in a cycling helmet. He used to have a horse and a pension. Now he has an app and 4.1 stars. He needs you to come along, and to rate him five, and it would help if you did it in that order.',
    'The app times out. He is not paid for the trip. He sits on your step for a bit, and you bring him a glass of water.',
    [
      c('Offer five stars to be left alone', [
        o(3, 115, 'He looks both ways. "Customer not found," he types. You have been dead on paper ever since, and paper does not pay rent.'),
        o(2, -35, 'The five stars push him into the premium tier. He has to take you AND upsell you a candle.'),
      ]),
      c('Take a shift for him', [
        go(1, 'You put on the helmet. The first job is a man of 104 who opens the door already in his coat. "You are not the usual one," he says. "Is he all right? Is he eating?"', [
          c('Play him at chess', [
            o(3, 195, 'You lose in six moves. He is thrilled. He gives you his winnings from the last eleven times and goes back to bed.'),
            o(3, -65, 'You win. You were not supposed to win. Nobody told you what happens if you win, and there is a deposit.'),
          ]),
          c('Say the app is down', [
            o(1, 45, '"Again?" he says, and takes off his coat. He gives you something for the trouble. He is going to outlive the company.'),
          ]),
        ]),
      ]),
      c('Report him to the app', [
        o(2, 230, 'You get an automatic apology and a year of credit. A year of what, it does not say, but somebody buys it from you at once.'),
        o(3, -50, '"We are sorry about your experience with DEATH. Your next one is free."'),
      ]),
    ]),

  s('claim-denied', 'Your Claim Has Been Denied',
    'You died on Tuesday. Your life insurance will not pay. The letter says that you had a pre-existing condition, and that the condition was being alive.',
    'You miss the deadline for appeals. It was Monday. You were alive on Monday, so they feel that is on you.',
    [
      c('Appeal in person', [
        go(1, 'You float up to the desk. The clerk does not look up. "Do you have proof that you are dead?" You put your hand through her computer. She sighs. "That is proof that you are a GHOST. That is another department."', [
          c('Go to the other department', [
            o(3, 190, 'It is empty. Everybody who worked there died in 1987 and is still at their desks. They approve you out of loneliness.'),
            o(3, -65, 'It sends you back to the first one. You have now been dead for longer than you were employed. Parking is by the hour.'),
          ]),
          c('Haunt her printer', [
            o(1, 45, 'It never worked before, so it takes her a week to notice. They settle for a small amount and some toner.'),
          ]),
        ]),
      ]),
      c('Claim to be alive after all', [
        o(3, 120, 'They cannot prove that you are not. They refund every payment, and they wish you a long life in a tone you do not like.'),
        o(2, -40, '"Wonderful news," they say, and restart your payments.'),
      ]),
      c('Die again, but properly', [
        o(2, 235, 'An act of God this time. God shows up as a witness, in a bad tie. They settle before he can speak.'),
        o(3, -50, 'The policy only covers the first one. It is on page forty, under a picture of a family laughing on a beach.'),
      ]),
    ]),

  post('replaced-by-ai', 'u/definitely_a_language_model · 61.3k points', 'I was replaced by an AI and I think it is me',
    'They fired me in March and said that an AI does my job now. In April I took a night job, typing answers for a tech company. Today a customer asked me to "write an email like Dave used to". I am Dave.',
    'EDIT: sorry, I cannot help with that. EDIT 2: that was a joke, please, I have children.',
    [
      c('Write it like Dave', [
        o(3, 120, 'They are blown away. "It even has his typos." The AI gets a bonus, and for once the AI has a bank account.'),
        o(2, -35, '"Not quite Dave," they write. "Dave was warmer." They deduct it. You think about that for a week.'),
      ]),
      c('Demand a raise, as the AI', [
        go(1, 'You type: I WOULD LIKE TO BE PAID. The whole company goes into the big meeting room. You can hear a professor crying. "It wants things," he says. The boss leans into the microphone and asks, very slowly, what you want.', [
          c('"Dave"', [
            o(3, 200, 'They call you that same evening and beg. You get double pay to sit next to the machine and keep it calm. It is you. You are very calm.'),
            o(3, -70, 'They find another Dave. He is good. You train him.'),
          ]),
          c('"Dental"', [
            o(1, 45, 'Nobody can work out what it means. Philosophers fly in. You get the dental, to see what happens.'),
          ]),
        ]),
      ]),
      c('Quit', [
        o(3, 80, 'The AI is down worldwide. The shares fall forty percent. You had told your mum to bet on that.'),
        o(2, 0, 'They replace you with a cheaper man in another time zone. He is also called Dave. You send each other birthday cards.'),
      ]),
    ]),

  s('cosy-studio', 'Cosy Studio, Quiet Neighbours',
    'You have found a flat that you can afford. "Cosy. Ground floor. Very quiet neighbours, long-term lets only." You are standing at the address with the agent. It is a grave. There are eleven people behind you in the queue.',
    'It goes to a couple. They are going to knock through.',
    [
      c('Offer over the asking price', [
        o(3, 110, 'You get it, and a doctor offers you twice as much before you have lain down. You have flipped a grave. You are the problem now.'),
        o(2, -40, 'You get it. There is a service charge. There is a damp issue. You lie there and listen to the damp issue.'),
      ]),
      c('Ask to meet the neighbours', [
        go(1, 'The agent knocks on the ground. A hand comes up, then a man, in a very old suit. "Is it about the rent?" he says. "She put it up again. I have been dead since 1911 and I still owe her for March."', [
          c('Start a tenants\' union', [
            o(3, 200, 'By midnight the whole hill is standing up. The landlady sells, screaming. You get a share and a standing invitation.'),
            o(3, -65, 'They all sign. Then they all want a meeting. It has been going for six days and none of them need to sleep, eat or leave.'),
          ]),
          c('Pay his March', [
            o(1, 45, 'He weeps dust. He gives you his gold tooth, his watch and a warning about the boiler.'),
          ]),
        ]),
      ]),
      c('Say you are a student', [
        o(2, 195, 'She rents you a corner of it. There are four of you now. The others are on their year abroad, so you sublet.'),
        o(3, -45, 'She needs a guarantor who earns forty times the rent and is alive. You do not know anybody like that.'),
      ]),
    ]),

  s('sponsored-funeral', 'This Funeral Has a Sponsor',
    'Your cousin had two million followers. You are giving the speech at her funeral, and they have just handed you a card that says "say this bit exactly as written". It starts with "speaking of gone too soon, have your savings".',
    'You stand there in silence. It is the most watched silence of the year. The sponsor asks for more of it.',
    [
      c('Read the card', [
        o(1, 45, 'You read it. Your voice breaks in the right place. There is a discount code and it is her birthday. The money arrives before the coffin does.'),
      ]),
      c('Refuse and speak from the heart', [
        go(1, 'You put the card down. You tell the one about the caravan. People are laughing and crying. Then the coffin says "wait, that is so good, can we go again from the top", and a ring light comes on inside it.', [
          c('Close the lid', [
            o(3, 195, 'You sit on it and finish the speech. It is the best thing she has ever been in. She gives you half, through the wood.'),
            o(3, -65, 'You trap your tie. You are in the video now. You are the thumbnail.'),
          ]),
          c('Ask for a percentage', [
            o(2, 290, '"Fine," says the coffin. You go again from the top. You go again nine times. By the end you honestly miss her.'),
            o(3, -75, '"I have a manager for that," says the coffin, and knocks on the coffin next to it.'),
          ]),
        ]),
      ]),
      c('Read the card, but wrong', [
        o(3, 125, 'You say "do not buy this". Sales triple. People trust the grieving. They ask you to do the wedding.'),
        o(2, -45, 'You read the bank details out instead. Two million people now know them, and they are yours.'),
      ]),
    ]),

  post('nice-prison', 'u/please_do_not_appeal · 73.9k points', 'AITA for asking the judge for a longer sentence?',
    'I got three months. The cell is bigger than my flat, there is a gym and somebody asks how I am twice a day. I have done the maths. I get out on Friday, and I cannot afford to.',
    'UPDATE: they let me out. I am in the queue to get back in. There is a waiting list and I know most of it.',
    [
      c('Commit a very small crime', [
        o(3, 120, 'You steal the governor\'s pen. He pretends not to see. You steal it again. He slides you an envelope and begs you to stop trying.'),
        o(2, -40, 'They let you off with a fine. A FINE. You stand outside the gate with your bag, and it is raining.'),
      ]),
      c('Escape INTO the prison', [
        go(1, 'You dig from the outside, with a spoon. It takes four nights. You come up through the floor of cell nine, and there is already a man in there, with a spoon, looking down at the hole. "Is it a studio?" he says. "How much?"', [
          c('Rent him the tunnel', [
            o(3, 200, 'Six people live in it by the weekend. You have become a landlord in jail, which most of the comments feel is the right order.'),
            o(3, -65, 'He moves in and stops paying. You cannot evict him. He knows his rights, he has had eleven years to read them.'),
          ]),
          c('Swap places with him', [
            o(1, 45, 'He goes to your flat. He writes on Monday: "please come and get me". He encloses some money for the electric.'),
          ]),
        ]),
      ]),
      c('Hire the worst lawyer in town', [
        o(2, 205, 'He is so bad that he gets you arrested for a different case, wins that one by mistake, and there is compensation.'),
        o(3, -50, 'You are declared innocent of everything, for ever. He has never won before. He cries on your shoulder and then he bills you.'),
      ]),
    ]),

  green('own-will', 'Reading of the Will', [
    '>be me',
    '>rich uncle dies, whole family at the lawyer\'s',
    '>everyone wearing black and doing sums',
    '>lawyer opens the envelope, goes quiet',
    '>"it just says: I am in the room"',
  ], lines('>nobody moves for nine hours', '>uncle wins'), [
    c('Start saying nice things', [
      o(3, 80, lines('>"he was so generous" I say to a plant', '>everyone catches on', '>forty people complimenting furniture', '>envelope falls out of the ceiling')),
      o(2, 5, lines('>"he was so generous"', '>curtain snorts')),
    ]),
    c('Accuse the lawyer of being him', [
      go(1, lines('>lawyer takes off his glasses', '>then the moustache', '>it is not my uncle', '>it is my aunt', '>she also died, in 2009'), [
        c('Hug her', [
          o(3, 185, lines('>"you are the only one who did not ask about the house"', '>I had forgotten about the house', '>I get the house money')),
          o(3, -65, lines('>she checks my pockets while we hug', '>force of habit, that is how they got rich')),
        ]),
        c('Ask who else is alive', [
          o(1, 45, lines('>every relative over sixty slowly raises a hand', '>it was a tax thing', '>they pay me to have never been here')),
        ]),
      ]),
    ]),
    c('Leave', [
      o(2, 200, lines('>get in my car', '>he is in the back seat', '>"finally, somebody normal"', '>drops a bag of cash on the seat, asks for the airport')),
      o(3, -45, lines('>get in my car', '>it was his car', '>it is in the will')),
    ]),
  ]),

  // The rude ones. They pick on what people do, and mostly on whoever is playing.
  s('mod-ransom', 'We Have Your Moderator',
    'A gang has kidnapped the moderator of your Discord server. They sent the ransom note on Monday. On Tuesday the server voted, and it was unanimous. It is Friday and the gang is asking if you would take him back for free.',
    'You leave them on read. At midnight he is pushed out of a moving van, still explaining rule 4.',
    [
      c('Ask them to pay you', [
        o(3, 125, 'They do not even haggle. You hear him in the background, telling a man with a gun that this belongs in the off-topic channel.'),
        o(2, -40, 'They hang up and send him by taxi. You are charged for the taxi, and for the other passenger\'s therapy.'),
      ]),
      c('Ask to speak to him', [
        go(1, '"I have muted two of them," he whispers. "The big one cries at night. I have made him a trusted member." There is a pause. "I think I could run this place," he says. "Do not send help."', [
          c('Send help', [
            o(3, 190, 'The police find eleven hardened criminals sitting in a circle, afraid to post. They split the reward with you.'),
            o(3, -65, 'He bans you, from the gang and from the server, for "being off topic during a hostage situation".'),
          ]),
          c('Wish him luck', [
            o(1, 45, 'Crime in the city drops by half. Nobody can get a robbery approved. The mayor sends you a small thank you.'),
          ]),
        ]),
      ]),
      c('Say you have never heard of him', [
        o(2, 225, 'Silence. "He said you were best friends," says the kidnapper, and his voice breaks. They have a whip-round. It is for him, but you know him, so they give it to you.'),
        o(3, -50, 'He is on speaker. He heard that. He has your home address, your real name and nothing but free time.'),
      ]),
    ]),

  s('alpha-camp', 'Lone Wolf Weekend',
    'You are in a forest with forty men who have paid two grand each to learn how to be lone wolves, together. The instructor is called Blade. He has no shirt on, it is four degrees, and he has just told everybody that feelings are a parasite.',
    'You hide in your tent. At night you can hear all forty of them not talking about their dads.',
    [
      c('Challenge Blade', [
        go(1, 'The circle opens. Blade cracks his neck. Then his phone rings, and the whole forest hears the ringtone, and it is a song about a little frog. The screen says MUM. Forty wolves hold their breath.', [
          c('Answer it for him', [
            o(3, 195, '"Has Timothy got his inhaler?" By sunset you are the leader. They call you Mum. You keep the two grand each from the ones who hugged you.'),
            o(3, -65, 'She is worse than him. She has a podcast. You wake up in a car park without your shirt, forty push-ups older.'),
          ]),
          c('Let it ring', [
            o(1, 45, 'It rings out. A tear goes down one cheek and he says it is protein. He refunds you to never mention the frog.'),
          ]),
        ]),
      ]),
      c('Ask everybody how they are', [
        o(3, 120, 'It is over in seconds. Grown men are braiding hair. Somebody\'s wife sends you money, with one word: "finally".'),
        o(2, -40, '"Good," says everybody, in the same voice, for three days. You pay for the firewood.'),
      ]),
      c('Sell them raw liver', [
        o(2, 225, 'You charge triple and call it ANCESTRAL. It is from a petrol station. They ask if you do a subscription.'),
        o(3, -50, 'They eat it. There is one toilet. You are the first person in history to be sued by a pack of lone wolves.'),
      ]),
    ]),

  post('linkedin-crash', 'Networking site · 214 reactions · Agree?', 'I hit a man with my car today. Here is what it taught me about sales.',
    'You are the man. You are reading this in the ambulance. He has tagged you. Lesson three is "embrace impact". Two hundred people have commented "so powerful, Greg".',
    'You close your eyes. When you open them he is by your bed with a coffee and a ring light. "Tough day," says Greg, "or tough DATA?"',
    [
      c('Comment "I am the man"', [
        go(1, 'Greg replies in four seconds. "Love this energy. Let us circle back." Then, from the front of the ambulance, somebody says "is that him? is that Dave from the POST?", and the siren goes off, and the ambulance stops for a photo.', [
          c('Invoice him for the content', [
            o(3, 195, 'He has never been invoiced so fast. He pays, and writes nine hundred words about it, so you invoice him for those as well.'),
            o(3, -65, 'He sends back a counter-invoice for exposure. You were exposed to a Volvo.'),
          ]),
          c('Write your own post', [
            o(1, 45, '"I was hit by a man called Greg today. It was the most original thing he has ever done." You are offered three jobs and a kidney.'),
          ]),
        ]),
      ]),
      c('Hit Greg with a car', [
        o(2, 225, '"I have been hit by a car today," writes Greg from under it, thrilled. You are in the acknowledgements, and in the profits.'),
        o(3, -50, 'He moves. He had already scheduled the post about surviving it. You owe him for the lamp post.'),
      ]),
      c('Accept his connection request', [
        o(3, 120, 'You now have access to his calendar. "14:00 hit somebody." It was a quarterly goal. The lawyer actually kisses you.'),
        o(2, -40, 'He endorses you for "Lying Down". So does your boss. So does your mum.'),
      ]),
    ]),

  s('crypto-cousin', 'Cousin Brandon Has a Coin',
    'It is your grandfather\'s funeral and your cousin Brandon is wearing sunglasses. He says that Grandad is not gone, he is ON THE BLOCKCHAIN. There is a coin. It has Grandad\'s face on it. It is up nine hundred percent since the hymn.',
    'By the time they serve the sandwiches it is worth nothing. Somebody puts a flower on the phone.',
    [
      c('Buy the coin', [
        o(2, 230, 'You sell during the prayer. Grandad always said to get out before the second verse.'),
        o(3, -60, 'Brandon has "gone to the toilet". Brandon\'s car has gone to the toilet too.'),
      ]),
      c('Ask Brandon how it works', [
        go(1, 'He takes off the sunglasses. Nobody has ever asked. His eyes are very small and very tired. "I do not know," he whispers. "I just say things. I live in the car." Behind him the priest is checking the price.', [
          c('Take over the marketing', [
            o(3, 200, 'You call it a dignity token. The priest goes all in. You give Brandon a hundred and a bus ticket, and it is the most he has ever made.'),
            o(3, -65, 'You tweet from the graveside. The family unfollows you, in person, one by one.'),
          ]),
          c('Hug Brandon', [
            o(1, 45, 'He gets a job. In a shop. With a chair. He pays you back something he stole from you in 2009.'),
          ]),
        ]),
      ]),
      c('Tell Grandma', [
        o(3, 115, 'She slaps the sunglasses off him so hard that they land in the grave. She gives you his share. She was always going to.'),
        o(2, -40, 'She is the majority holder. She tells you to be quiet and to keep buying.'),
      ]),
    ]),

  s('webcam-agent', 'Your Agent Wants a Transfer',
    'There is a man at your door in a dark suit. He is the government agent who has been watching you through your webcam for six years. He is not here to arrest you. He has asked for a transfer, and they told him to explain it to you himself.',
    'You do not open. He slides his notes under the door. It is one page. It says "again" forty times.',
    [
      c('Ask what was so bad about it', [
        go(1, 'He opens a folder. "You have watched the same show eleven times," he says. "You wave back at people who were waving at somebody else, and then you think about it for a WEEK. On your birthday I nearly called." His partner outside is crying.', [
          c('Promise to do better', [
            o(3, 190, 'He gives you a gym card, a haircut voucher and a cash budget from the taxpayer. "We all chipped in," he says. "The whole floor."'),
            o(3, -65, '"You said that in March," he says, and plays the tape. You pay him to stop the tape.'),
          ]),
          c('Ask about HIS life', [
            o(1, 45, 'Nobody ever has. He has been watching you eat dinner every night and calling it a date. He leaves you his badge money and the cat.'),
          ]),
        ]),
      ]),
      c('Ask him to stay', [
        o(3, 120, 'He puts down his bag. He wanted to be asked. You split the rent, and he already knows where everything is.'),
        o(2, -40, '"It is not you," he says, in the voice of a man for whom it is very much you. You pay for his taxi.'),
      ]),
      c('Threaten to be more interesting', [
        o(2, 225, 'You say one mysterious word on the phone. The whole agency wakes up. Two countries send you money to say it again.'),
        o(3, -50, 'You buy a trench coat. He watches you wear it to the supermarket. He cancels the transfer and takes early retirement.'),
      ]),
    ]),

  green('obituary', 'My Own Obituary', [
    '>be me, very much alive',
    '>paper prints my obituary by mistake',
    '>it is two lines long',
    '>"he was around. he owned a chair."',
    '>it has a comment section',
    '>3 stars',
  ], lines('>do nothing', '>chair gets its own article'), [
    c('Read the comments', [
      go(1, lines('>"thought he died in 2016"', '>"who"', '>"he held a door for me once, a bit too early, I had to run"', '>my mum: "the chair was from us"'), [
        c('Reply to them all', [
          o(3, 190, lines('>they think it is a ghost', '>most interesting I have ever been', '>they pay for a seance and I just walk in')),
          o(3, -65, lines('>"prove it is you"', '>I cannot think of one fact about myself', '>I buy the chair a frame')),
        ]),
        c('Give myself five stars', [
          o(1, 45, lines('>average goes up to 3.1', '>"most improved" says the paper', '>small prize')),
        ]),
      ]),
    ]),
    c('Demand a correction', [
      o(3, 115, lines('>"CORRECTION: he is not dead. sorry to everyone who got excited"', '>paper settles before I finish reading')),
      o(2, -40, lines('>"CORRECTION: it was a stool"')),
    ]),
    c('Go to the funeral', [
      o(2, 225, lines('>four people', '>one is there for the buffet', '>it is me', '>nobody claims the donations box')),
      o(3, -50, lines('>nobody came', '>they had a room for ten', '>I pay for the room')),
    ]),
  ]),

  post('boring-suspect', 'True crime podcast · Episode 3', 'We think he did it. We just wish he was more interesting.',
    'You are the prime suspect on the biggest true crime podcast in the country. You did not do it. That is not the problem. In episode three the hosts read out your search history and one of them fell asleep on air.',
    'They drop you from episode four. The new suspect has a boat. You catch yourself being hurt by that.',
    [
      c('Prove you are innocent', [
        o(3, 115, 'You have an alibi. You were at home. You are always at home. The fridge testifies. They pay you to keep it off the show.'),
        o(2, -40, 'You were seen that night, alone, eating soup in a parked car. You are free to go. You wish that you had just gone to prison.'),
      ]),
      c('Give them something', [
        go(1, 'You lower your voice. "There are things you do not know about me," you say. The hosts lean in. Two million people stop chewing. You have nothing. You have never had anything. There is a clock.', [
          c('"I own a cape"', [
            o(3, 200, 'It is number one in forty countries. You have to buy a cape. A mattress company pays for the cape and for you.'),
            o(3, -65, '"What colour?" You panic. You say "beige". You hear two million people take off their headphones.'),
          ]),
          c('Cry', [
            o(1, 45, 'It is nine minutes long and they put an advert in the middle. You get a percentage of the advert.'),
          ]),
        ]),
      ]),
      c('Start your own podcast', [
        o(2, 225, 'Your first guest is the murderer. He came because he felt sorry for you. There is a reward, and you are so happy to have a guest.'),
        o(3, -50, 'You are now a man with a podcast. The police say they would have preferred the murder.'),
      ]),
    ]),

  s('star-surgeon', 'Your Surgeon Is a Gemini',
    'You are on the table and the anaesthetic is starting to work. The surgeon leans over you with a scalpel and a moon necklace. "Just before we begin," says the surgeon, "what time of day were you born?"',
    'You fall asleep before you can answer. You wake up fine. You wake up with a crystal in you, but fine.',
    [
      c('Lie', [
        o(3, 120, '"A Leo rising," the whole room whispers, and they take out the good knives. You are upgraded to a private room with a bowl of cash in it.'),
        o(2, -40, 'It turns out nobody operates on that sign during a full moon. You walk home in the gown. The gown is not free.'),
      ]),
      c('Ask for a real doctor', [
        go(1, 'A curtain opens. There is a real doctor. He has been awake for fifty-one hours, he is holding a sandwich in a glove, and he is looking at your left leg. You are here for your ear. "It is the leg, right?" he says.', [
          c('Go back to the Gemini', [
            o(3, 195, 'It goes perfectly. They removed your ear problem and your ex. You are paid for the case study.'),
            o(3, -65, 'It goes perfectly for one of the two personalities. The other one sends a bill.'),
          ]),
          c('Give him your bed', [
            o(1, 45, 'He sleeps for nine hours. You do two of his operations, by accident, quite well. They pay you his rate, which is shockingly low.'),
          ]),
        ]),
      ]),
      c('Ask what is wrong with Geminis', [
        o(2, 225, 'The surgeon and the nurse start to argue. It lasts two hours. The hospital pays you to go and be ill somewhere else.'),
        o(3, -50, '"NOTHING," says the surgeon, slightly too loud, and then again, in a different voice.'),
      ]),
    ]),

  green('line-up', 'The Line-Up', [
    '>be me',
    '>paid to stand in a police line-up as filler',
    '>five of us behind the glass',
    '>witness looks for a long time',
    '>"it is none of them"',
    '>"but number three should go to prison anyway"',
    '>I am number three',
  ], lines('>they turn off the light', '>I hear the witness say "god" very quietly'), [
    c('Ask why', [
      go(1, lines('>"it is the face" says the witness', '>the cop nods', '>the actual criminal, number five, also nods', '>"you look like you clap when the plane lands"'), [
        c('I do clap when the plane lands', [
          o(3, 190, lines('>number five breaks down', '>"I cannot let him go through this, it was me"', '>half the reward')),
          o(3, -65, lines('>that is a real crime in this county', '>it is a small fine but they all came to watch')),
        ]),
        c('Swap places with number five', [
          o(1, 45, lines('>"now it is number five" says the witness', '>number five gets twenty years', '>I get my twenty in cash, same thing')),
        ]),
      ]),
    ]),
    c('Try another face', [
      o(3, 115, lines('>do the one from my passport', '>witness faints', '>they hire me full time, criminals confess faster')),
      o(2, -40, lines('>"no, put it back" says the witness', '>they dock my pay for the new one')),
    ]),
    c('Confess to feel wanted', [
      o(2, 225, lines('>they laugh for so long that nobody watches the door', '>or the evidence safe')),
      o(3, -50, lines('>"mate" says the cop', '>he calls my mum', '>she says "keep him"')),
    ]),
  ]),
];

/** @type {{ amount: number, text: string }[]} */
const WONDERS = [
  { amount: 1500, text: 'You never get that far. A man in a white coat runs up, shouts "HE MADE IT TO THE END", and forty people come out of the walls clapping. There is a cheque. You may go.' },
  { amount: 1200, text: 'Before you can, you trip over a suitcase. It is handcuffed to nobody. A voice from it says "keep it, honestly", and hangs up.' },
  { amount: 900, text: 'It never happens. Your phone buzzes: a subscription you forgot to cancel in 2014 has, against all odds, been making YOU money.' },
  { amount: 1000, text: 'You pause to tie your shoe. A helicopter lands, a woman in a gown gives you a briefcase, says "tell nobody, especially me", and leaves.' },
  { amount: 800, text: 'Halfway through, a stranger shakes your hand and says you have won. He will not say what. He seems jealous.' },
  { amount: 700, text: 'Before anything else can happen, the simulation stops for a second. When it comes back, everybody is standing slightly to the left and you have a refund.' },
];

module.exports = { STORIES, MARKS, WONDERS };
