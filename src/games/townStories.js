// @ts-check
// Everything the daily paper can say about the town. It reports small things with a straight face.
// Capitals in a placeholder ({NAME}) mean the value is printed in capitals.

/**
 * @typedef {object} Desk
 * @property {string[]} h headlines
 * @property {string[]} [big] extra headlines for a large sum
 * @property {string[]} s the line under the headline
 * @property {string} fact the first paragraph, which carries the numbers
 * @property {string[]} color further paragraphs
 * @property {string[]} items the same news when it is not the lead
 * @property {string} total the large line at the foot of the page
 */

/** @type {Record<string, Desk>} */
const DESKS = {
  crimeWin: {
    h: [
      '{NAME} COMES INTO MONEY', 'POLICE ASK {NAME} ABOUT THE NEW HAT', 'CRIME PAYS, SAYS LOCAL, SHOWING RECEIPT',
      '{NAME} DENIES HAVING A GOOD DAY', 'NEIGHBOURS NOTICE {NAME} BUYING NAME BRANDS', 'INQUIRY OPENED INTO {NAME} WHISTLING',
      '{NAME} "FOUND IT", COUNCIL TOLD', 'SUSPICIOUSLY CHEERFUL PERSON SPOTTED', '{NAME} PAYS FOR SOMETHING IN FULL',
    ],
    big: ['{NAME} NOW TOO RICH TO QUESTION', 'BANK ASKS {NAME} TO STOP', 'TOWN ECONOMY MOVES TO {NAME}'],
    s: [
      'Sources describe the walk home as "bouncy"', 'No victim has come forward, several have looked up', 'The money is said to smell faintly of canal',
      '{name} would like it known that this was work', 'A spokesman for honest labour declined to comment', 'Police say they will look into it after lunch',
      'Relatives not seen since 2019 are already on a bus',
    ],
    fact: '{name} ended the day {amount} BREAD richer by means this newspaper has agreed to call "private".',
    color: [
      'Witnesses say the suspect counted it twice, then a third time facing the wall.',
      'A neighbour, who asked to be called only Neighbour, said it was always the quiet ones, and also the loud ones.',
      'The council has no rule against this. It has scheduled a meeting about having one, pending biscuits.',
      'Asked how it was done, {name} said "carefully" and then fell over a bin.',
      'The police station confirms it received the report. It is currently under a mug.',
      'Local shops report a sharp rise in one person asking for the good one.',
    ],
    items: [
      '{name} is up {amount} BREAD and will not say how.',
      'Police note that {name} now owns two chairs. Amount involved: {amount}.',
      '{name} acquired {amount} BREAD. The paperwork is a napkin.',
      'Congratulations or condolences to whoever lost the {amount} {name} found.',
      '{name}, {amount} BREAD heavier, has started using the word "portfolio".',
    ],
    total: '{amount} BREAD, origin unclear',
  },
  crimeLoss: {
    h: [
      '{NAME} LOSES ARGUMENT WITH REALITY', 'PLAN BY {NAME} FAILS AT THE PLAN STAGE', '{NAME} PAYS, AGAIN, FOR AN IDEA',
      'CRIME DOES NOT PAY, {NAME} CONFIRMS', '{NAME} OUTWITTED, POSSIBLY BY A GATE', 'LOCAL MASTERMIND ASKS FOR BUS FARE',
      'WALLET OF {NAME} DECLARED A QUIET AREA', '{NAME} HAS HAD A LEARNING EXPERIENCE', 'IT SEEMED GOOD AT THE TIME, SAYS {NAME}',
    ],
    big: ['{NAME} LOSES THE LOT, KEEPS THE HAT', 'HISTORIC SETBACK FOR {NAME}', 'CHARITY CONCERT PLANNED FOR {NAME}'],
    s: [
      'Damage is mostly financial and partly to the trousers', 'A goat that saw everything has offered to testify',
      '{name} describes the outcome as "a soft launch"', 'Friends urge a hobby, preferably a seated one', 'The money is believed to be very happy where it is',
      'Police attended, laughed, and filled in a form', 'Experts say this was avoidable from several directions',
    ],
    fact: '{name} is {amount} BREAD poorer this evening after an undertaking that nobody else had recommended.',
    color: [
      'The equipment list, recovered at the scene, reads: confidence, one glove.',
      'A passer-by said it was the worst thing she had seen done on purpose.',
      'Asked whether there would be another attempt, {name} looked at the ladder for a long time.',
      'The victim of the crime has not been identified and may have been {name}.',
      'The town library reports the relevant book on the subject is still on the shelf, unopened.',
      'Officers kindly drove the suspect home, then sent an invoice for the petrol.',
    ],
    items: [
      '{name} is down {amount} BREAD and up one story.',
      'A scheme by {name} closed early. Losses: {amount}.',
      '{name} paid {amount} BREAD to find out it would not work.',
      'Found: the dignity of {name}. Still missing: {amount} BREAD.',
      '{name} spent the afternoon losing {amount}. Staff say it went well for staff.',
    ],
    total: '{amount} BREAD, gone to a better place',
  },
  miracle: {
    h: [
      'MIRACLE REPORTED NEAR {NAME}', '{NAME} SURVIVES OWN PLAN', 'VICAR ASKED TO EXPLAIN {NAME}',
      'IT WORKED, AND {NAME} CANNOT SAY WHY', 'ODDS FILE COMPLAINT AGAINST {NAME}', '{NAME} DOES THE IMPOSSIBLE, BADLY',
      'SCIENTISTS POINT AT {NAME} AND SHRUG', 'PIGEONS GATHER IN HONOUR OF {NAME}', 'NOBODY BELIEVES {NAME}, INCLUDING {NAME}',
    ],
    s: [
      'A plaque has been ordered and already spelled wrong', 'Three witnesses have since taken up religion', 'The probability office has closed for the day',
      '{name} insists it was skill and then dropped a spoon', 'Pilgrims are asked not to stand on the flower beds', 'The chances were described as "rude"',
    ],
    fact: 'Something happened to {name} today that does not happen, and {amount} BREAD changed direction because of it.',
    color: [
      'Those present report a warm light, later traced to a kebab van.',
      'The council has fenced off the spot and is charging admission.',
      'A retired mathematician watched the whole thing and then went to lie down in a hedge.',
      '{name} has been asked to touch several lottery tickets and one sick geranium.',
      'This newspaper has checked the facts and would like to check them again with a grown-up.',
    ],
    items: [
      '{name} beat odds that had never been beaten. {amount} BREAD involved.',
      'A minor miracle visited {name}. It left {amount} BREAD of evidence.',
      '{name} did something unrepeatable and is now trying to repeat it.',
      'Statisticians ask {name} to sit still. Sum in question: {amount}.',
      'The vicar has seen what {name} did and prefers not to discuss it.',
    ],
    total: '{amount} BREAD, by divine oversight',
  },
  debt: {
    h: [
      '{NAME} NOW OWES MORE THAN THEY OWN', '{NAME} GOES BELOW ZERO', 'BALANCE OF {NAME} FOUND UNDERGROUND',
      '{NAME} DISCOVERS NEGATIVE NUMBERS', 'COUNCIL TO LIGHT A CANDLE FOR {NAME}', '{NAME} IN THE RED, PREFERS "CRIMSON"',
      'BAILIFF SEEN PRACTISING NAME OF {NAME}', 'MONEY OF {NAME} NOW PURELY THEORETICAL', '{NAME} REPORTED FINANCIALLY SUBTERRANEAN',
    ],
    big: ['{NAME} OWES A SUM WITH ITS OWN WEATHER', 'DEBT OF {NAME} VISIBLE FROM THE HILL', '{NAME} TOO DEEP FOR THE ROPE WE HAVE'],
    s: [
      'Creditors describe themselves as patient, in a tone', '{name} says it is only a number with a small line in front',
      'A collection tin has appeared and is also empty', 'The sofa has been asked to stay where it can be reached', 'Friends have started answering the door as strangers',
      'Financial advisers recommend not being in this position',
    ],
    fact: 'The books show {name} at {amount} BREAD below nothing, a depth the town had reserved for drains.',
    color: [
      'A letter has been sent. It is printed in a font chosen to be frightening.',
      '{name} was later seen explaining compound interest to a duck, who did not lend anything either.',
      'The bank says the door is always open. It added that the door is being sold.',
      'Neighbours have kindly offered to stop mentioning it once they have all mentioned it.',
      'Work is available. It begins early, which has been listed as the main obstacle.',
      'The pawn shop declined the collection of novelty spoons with what staff called real sorrow.',
    ],
    items: [
      '{name} is {amount} BREAD under. Do not lend them a ladder, they will pawn it.',
      'Debt corner: {name} owes {amount} and has begun wearing a false moustache.',
      '{name} went {amount} below zero and says the view is fine.',
      'Somebody is at the door for {name}. It concerns {amount} BREAD.',
      '{name} now has minus {amount}. Accountants are calling it a shape.',
    ],
    total: '{amount} BREAD in the hole',
  },
  robberyOk: {
    h: [
      '{VICTIM} ROBBED IN BROAD PRETENCE', '{NAME} HELPS SELF TO {VICTIM}', 'THEFT AT HOME OF {VICTIM}, KETTLE SPARED',
      '{NAME} SEEN LEAVING WITH BOTH ARMS FULL', '{VICTIM} LOOKS AWAY ONCE, REGRETS IT', 'NEIGHBOURHOOD WATCH WAS WATCHING TELEVISION',
      '{NAME} DENIES KNOWING {VICTIM} OR THEIR TIN', 'CRIME WAVE CONSISTS OF {NAME}', '{VICTIM} WOULD LIKE A WORD WITH {NAME}',
    ],
    big: ['GREAT ROBBERY OF {VICTIM}', '{VICTIM} CLEANED OUT, INCLUDING CRUMBS', '{NAME} NEEDS A SECOND TRIP'],
    s: [
      'A garden gnome was present and has refused to cooperate', 'The thief wiped their feet, which police call a clue', 'No windows were harmed, only trust',
      '{name} says it was a loan and will not discuss the terms', 'Residents advised to own less and watch it more', 'The dog was bribed with what is described as ham',
    ],
    fact: '{name} relieved {victim} of {amount} BREAD today. Both parties had joined the game, so the police are treating it as a hobby.',
    color: [
      '"I was only gone a minute," said {victim}, who was gone for forty.',
      'The thief is described as average height for somebody carrying that much.',
      'A note was left. It said "sorry", then "not very", and was unsigned apart from the signature.',
      'The police have made a sketch. It is of a horse. They are pursuing the horse.',
      '{victim} has since bought a padlock, or has at least looked at one in a shop window.',
      'Neighbours heard nothing, apart from a voice shouting "I am stealing this" at around noon.',
    ],
    items: [
      '{name} took {amount} BREAD from {victim}. The gnome saw.',
      '{victim} reports {amount} BREAD missing and {name} unusually friendly.',
      'Theft: {amount} BREAD, from {victim}, by {name}, with a bag.',
      '{name} visited {victim} and left {amount} heavier.',
      'If {victim} asks, {name} has been here all day. Sum involved: {amount}.',
    ],
    total: '{amount} BREAD changed pockets',
  },
  robberyFail: {
    h: [
      '{NAME} ROBS NOTHING, PAYS EXTRA', '{VICTIM} DEFEATS {NAME} BY BEING IN', '{NAME} STUCK IN CAT FLAP OF {VICTIM}',
      'BURGLARY ABANDONED AFTER LOUD SNEEZE', '{NAME} CAUGHT RED FACED', '{VICTIM} MAKES PROFIT ON OWN BURGLARY',
      'DOORMAT OF {VICTIM} REPELS INTRUDER', '{NAME} LEAVES FULL ADDRESS AT SCENE', 'THIEF {NAME} ASKS VICTIM FOR A PLASTER',
    ],
    s: [
      'The disguise was a lampshade and the room had no lamp', '{name} maintains they were checking the gutters', 'Victim describes the attempt as "nice to have company"',
      'A rake has been praised for its quick thinking', 'The getaway bicycle had been locked by its owner', 'Police took statements and a slice of cake',
    ],
    fact: '{name} set out to rob {victim}, was caught, and paid {amount} BREAD so that everyone could stop looking at each other.',
    color: [
      '"I thought it was the plumber," said {victim}, who has since hired the intruder to look at the sink.',
      'The plan had been drawn up on the back of a bus ticket, which also had the wrong address.',
      'Witnesses say the suspect tried to leave through a wardrobe.',
      'The break-in kit contained a spoon, a second spoon and a drawing of a key.',
      '{name} has promised to never do it again in quite that way.',
    ],
    items: [
      '{name} failed to rob {victim} and paid {amount} BREAD for the lesson.',
      '{victim} is {amount} BREAD up after finding {name} in the pantry.',
      'Attempted theft by {name}. Fine: {amount}. Dignity: not assessed.',
      '{victim} thanks {name} for the visit and the {amount}.',
      'A rake stopped {name} outside the house of {victim}. Cost: {amount}.',
    ],
    total: '{amount} BREAD paid in apology',
  },
  heistOk: {
    h: [
      '{NAME} AND FRIENDS EMPTY SOMETHING', 'HEIST SUCCEEDS DESPITE THE PEOPLE IN IT', 'CREW OF {NAME} WALKS OUT CARRYING',
      'VAULT FOUND OPEN, SMELLING OF SNACKS', '{NAME} ORGANISES A WORK OUTING', 'MONEY LEAVES TOWN IN LOW GEAR',
      'GUARD SAYS HE ONLY BLINKED', 'POLICE ARRIVE IN TIME TO WAVE', '{NAME} DENIES LEADING ANYONE ANYWHERE',
    ],
    big: ['THE BIG ONE, AND {NAME} HAD THE BAG', 'EVERY BANKER IN TOWN SITS DOWN', 'CREW OF {NAME} NOW AN ECONOMY'],
    s: [
      'The alarm is being retrained', 'Neighbours took it for a removal firm and held the door', 'A receipt was left, which accountants appreciate',
      '{name} says they were at a pottery class, all of them', 'Insurers have asked to speak to someone less honest', 'The guard has been promoted away from doors',
    ],
    fact: 'A crew of {crew}, led by {name}, paid a visit to {job} and came away with {amount} BREAD.',
    color: [
      'Investigators found a map on which the word "vault" had been circled and then decorated.',
      'The management has released a statement consisting of one long vowel.',
      'Members of the crew are asked to stop practising their surprised faces on the high street.',
      'A witness says they left singing. She knew the song and did not care for the arrangement.',
      'Security has been improved since. There is now a second chair for the guard.',
    ],
    items: [
      '{name} and crew took {amount} BREAD from {job}.',
      'Heist at {job}: {amount} BREAD gone, {name} "busy that day".',
      'A party of {crew} under {name} made off with {amount}.',
      '{job}, lighter by {amount}. Ask {name}, who will not answer.',
      '{name} led {crew} people to {amount} BREAD and most of the way home.',
    ],
    total: '{amount} BREAD missing',
  },
  heistFail: {
    h: [
      'HEIST ENDS IN PAPERWORK', '{NAME} LEADS CREW TO NOTHING', 'ENTIRE PLAN DEFEATED BY A DOOR',
      'CREW OF {NAME} ASSISTING POLICE, POORLY', 'MONEY SAFE, REPUTATIONS NOT', '{NAME} "WOULD PICK THE SAME PEOPLE AGAIN"',
      'BANK UNHARMED, GUARD MILDLY INTERESTED', 'MASTER PLAN FOUND TO BE A SHOPPING LIST', '{NAME} BOOKS CELLS AS A GROUP',
    ],
    s: [
      'Police describe the arrests as "restful"', 'The getaway driver has admitted to not driving', '{name} blames the floor',
      'Lawyers are delighted and have already bought a boat', 'A guard with one eye open outperformed the lot', 'The masks were found to be transparent',
    ],
    fact: 'A crew of {crew} under {name} visited {job} and left with nothing at all, in several directions.',
    color: [
      'The plan called for silence. Somebody had brought a kazoo for morale.',
      'Officers say the suspects gave up each other in alphabetical order.',
      'The target has sent the crew a card. It reads "do come again" and police are not amused.',
      'One member is said to have asked a guard the way to the vault, and to have written it down.',
      'A rescue was discussed at length in the pub and remains at that stage.',
    ],
    items: [
      '{name} and crew failed to rob {job}. Nobody is surprised.',
      'A party of {crew} went to {job} and came back with fines.',
      '{job} reports no losses after a visit from {name}.',
      'Heist by {name}: outcome, none. Bail: ask a relative.',
      '{name} is recruiting again. Applicants should know about {job}.',
    ],
    total: 'Nothing taken. Not a button.',
  },
  jackpot: {
    h: [
      '{NAME} HITS IT BIG', 'MACHINE GIVES UP AND PAYS {NAME}', '{NAME} WINS, WILL NOT STOP SAYING SO',
      'LUCK SPOTTED IN TOWN, LEAVES WITH {NAME}', '{NAME} NOW ACCEPTING FRIEND REQUESTS', 'CASINO MANAGER TAKES UP LONG WALKS',
      '{NAME} CLAIMS TO HAVE A SYSTEM', 'LOCAL PERSON RIGHT FOR ONCE', 'THE ODDS APOLOGISE TO NOBODY BUT {NAME}',
    ],
    big: ['{NAME} BREAKS THE BANK, BANK CRIES', 'JACKPOT OF THE DECADE, SINCE TUESDAY', 'TOWN FORMS QUEUE BEHIND {NAME}'],
    s: [
      'The system is "pressing it", sources confirm', '{name} has begun tipping in a threatening manner', 'Cousins are converging from three counties',
      'The house says it is very happy, through its teeth', 'A lucky sock has been taken in for questioning', 'Winnings expected to last until about the weekend',
    ],
    fact: '{name} took {amount} BREAD at {game} today and has been unbearable ever since.',
    color: [
      '"I knew," said {name}, who on the previous forty occasions had also known.',
      'Staff report the winner asked for the money in a large sack with a sign on it.',
      'A gambling charity reminds readers that the machine has a much longer memory than one afternoon.',
      'The winner plans to invest it sensibly, starting with a second, identical go.',
      'Several people who were nowhere near have described the moment in detail.',
    ],
    items: [
      '{name} won {amount} BREAD at {game}. Form an orderly queue.',
      '{game} paid {name} {amount} and has been reported unwell.',
      '{name} is up {amount} from {game} and owns sunglasses now.',
      'Big win for {name}: {amount}. Small party to follow.',
      '{name} got {amount} out of {game}. The staff would like it back.',
    ],
    total: '{amount} BREAD, won fairly',
  },
  lotteryOk: {
    h: [
      '{NAME} WINS THE LOTTERY', 'LOTTERY WINNER {NAME} "WILL NOT CHANGE", BUYS HAT', 'SIX NUMBERS FALL FOR {NAME}',
      '{NAME} QUITS JOB IN SONG FORM', 'WINNING TICKET FOUND IN POCKET OF {NAME}', 'MATHEMATICIANS ASK {NAME} TO LEAVE THE ROOM',
      '{NAME} HAS NEVER BEEN MORE RELATED', 'LOTTERY PAYS {NAME}, REGRETS IT', 'LOCAL TICKET TURNS OUT TO WORK',
    ],
    big: ['{NAME} WINS ENOUGH TO BE SUED', 'TOWN RENAMES BENCH AFTER {NAME}', '{NAME} NOW A FINANCIAL INSTITUTION'],
    s: [
      'The numbers were picked by a cat, says the winner', 'Eleven people have remembered lending {name} money', 'The winner asked for privacy and a parade',
      'Runners-up are described as "fine about it", loudly', 'A financial adviser was seen climbing the fence', 'The cheque did not fit through the door',
    ],
    fact: '{name} won {amount} BREAD in the Sunday lottery. The drum has been checked, twice, by people who also had tickets.',
    color: [
      '"Money will not change me," said {name}, from inside a second hat.',
      'A former classmate describes the winner as a close friend, and has asked how the surname is spelled.',
      'The winner plans to give a part of it to charity, once charity stops calling.',
      'Experts put the odds at very low. The winner puts them at "obviously".',
      'Neighbours held a small party in the hope of being noticed.',
    ],
    items: [
      '{name} won {amount} BREAD in the lottery and cannot come to the phone.',
      'The Sunday draw made {name} {amount} BREAD richer and much taller.',
      'Lottery: {amount} BREAD to {name}. Everybody else gets the experience.',
      '{name} holds the winning ticket, {amount} BREAD and eye contact.',
      'After the draw, {name} has {amount} BREAD more and nine new cousins.',
    ],
    total: '{amount} BREAD, taxed by relatives',
  },
  lotteryFail: {
    h: [
      'LOTTERY WINS LOTTERY', 'HOUSE DRAWS OWN TICKET, ACTS SURPRISED', '{NAME} WAS ONE NUMBER OFF, SIX TIMES',
      'WINNING TICKET BELONGED TO THE DRUM', '{NAME} HAD "A FEELING", FEELING WRONG', 'POT STAYS PUT, {NAME} DOES NOT',
      'DREAMS POSTPONED UNTIL SUNDAY', '{NAME} RETURNS BOAT CATALOGUE', 'NOBODY WINS, ORGANISER HAPPY FOR THEM',
    ],
    s: [
      'The organiser called it "a win for lotteries everywhere"', '{name} had already told the boss what they thought', 'The same numbers will be tried again, for justice',
      'A resignation letter is being unposted', 'The drum denies any personal connection to the drum', 'The pot is described as resting',
    ],
    fact: 'The Sunday lottery drew one of its own tickets, not the one {name} was holding. {amount} BREAD stays in the pot.',
    color: [
      '"It is about taking part," said the lottery, putting the money back in the drum.',
      'The losing ticket will be framed, burned, or used as a bookmark, depending on the evening.',
      'Statisticians say this was the likeliest result. They were asked to leave as well.',
      '{name} maintains that the numbers were right and the draw was wrong.',
      'Plans for the money included a boat, a second boat, and an apology to nobody.',
    ],
    items: [
      'The lottery kept its {amount} BREAD. {name} kept the ticket.',
      'No luck for {name} on Sunday. {amount} BREAD is still in the drum.',
      '{name} did not win the lottery and would like to speak to the balls.',
      'The house won its own draw. {name} clapped, slowly.',
      'Still in the pot: {amount} BREAD. Still in denial: {name}.',
    ],
    total: '{amount} BREAD, still in the drum',
  },
  bailiff: {
    h: [
      'BAILIFF TAKES {ITEM} FROM {NAME}', '{NAME} LOSES {ITEM} TO DUE PROCESS', '{ITEM} REMOVED IN DAYLIGHT',
      'FAREWELL TO THE {ITEM} OF {NAME}', 'BAILIFF CALLS, {NAME} PRETENDS TO BE OUT', 'STREET TURNS OUT TO WATCH {ITEM} LEAVE',
      '{ITEM} NOW PROPERTY OF THE COURT', '{NAME} SEEN CLINGING TO DOORFRAME', '{ITEM} "DID NOTHING WRONG", SAYS OWNER',
    ],
    s: [
      'The {item} was cooperative and offered no resistance', 'A minute of silence was observed and then talked over', 'Bailiff says it was the only thing worth carrying',
      '{name} is said to be taking it one room at a time', 'Candles may be left where it used to stand', 'The receipt is now the nicest thing in the house',
    ],
    fact: 'A bailiff called on {name} this afternoon and left with one {item}, held in place under his arm.',
    color: [
      'The {item} had been in the family for almost a fortnight.',
      'Neighbours brought folding chairs. Two of those were taken as well by mistake.',
      '{name} asked for a moment alone with it and attempted to leave by the back.',
      'The bailiff said he takes no pleasure in his work, while visibly enjoying the {item}.',
      'The item will be auctioned on Saturday, where interest is expected to be nil.',
    ],
    items: [
      'The bailiff removed one {item} from the home of {name}.',
      '{name} is now without a {item}. Please do not bring it up.',
      'Seen leaving the house of {name}: a bailiff, a {item}.',
      'For auction Saturday: a {item}, recently the pride of {name}.',
      '{name} waves goodbye to a {item}. The {item} did not wave back.',
    ],
    total: 'One {item}, seized',
  },
  notice: {
    h: [
      '{NAME} PAYS TO SAY SOMETHING', 'QUIET DAY BROKEN BY {NAME}', 'NOTICE RECEIVED, TOWN ON ALERT',
      'NOTHING HAPPENS, {NAME} BUYS SPACE ANYWAY', '{NAME} HAS AN ANNOUNCEMENT', 'ADVERT OFFICE REOPENS FOR {NAME}',
      '{NAME} PAYS IN CASH, AVOIDS EYE CONTACT', 'SMALL PRINT IS TODAY\'S BIG NEWS', '{NAME} WOULD LIKE YOUR ATTENTION',
    ],
    s: [
      'Full text in the box at the foot of the page', 'No crimes were reported, which is itself suspicious', 'The editor has read it twice and taken the money',
      '{name} waited at the counter until it was printed', 'Readers are advised to sit down first, or not', 'Nothing else occurred that could be proved',
    ],
    fact: 'Nothing of note was reported in town today, apart from {name} arriving at our office with {amount} BREAD and a statement.',
    color: [
      'Crime figures for the day stand at zero, and officers have been seen tidying a drawer.',
      'Our reporter waited by the canal until dusk. The canal had no comment.',
      'The editor thanks the advertiser, without whom this page would be a drawing of a chair.',
      'Readers who want more news are invited to go out and cause some.',
      'A man on the high street said something, but he said it to a bollard.',
    ],
    items: ['{name} has placed a notice. See the box below.'],
    total: '{amount} BREAD spent on words',
  },
};

// {about} is who the notice is about and {by} is who paid. Each has to fit the box with long names.
const NOTICES = {
  lost: { label: 'Lost', texts: [
    'LOST: the sense of direction of {about}. Last seen heading the other way.',
    'LOST: one left shoe, property of {about}. The right one is beside itself.',
  ] },
  wanted: { label: 'Wanted', texts: [
    'WANTED: {about}, for questioning about a ladle. Do not approach with a ladle.',
    'WANTED: {about}. Reward offered, in the form of a firm nod.',
  ] },
  sale: { label: 'For sale', texts: [
    'FOR SALE: opinions of {about}. Barely examined. Buyer collects.',
    'FOR SALE: a wardrobe, contents include {about}. No returns.',
  ] },
  apology: { label: 'Apology', texts: [
    '{by} apologises to {about} for the incident, and regrets only that there were witnesses.',
    'SORRY, {about}. It was {by}. It will probably be {by} again.',
  ] },
  obituary: { label: 'Obituary', texts: [
    'IN MEMORY of the houseplant of {about}. It asked for so little. It did not get it.',
    'THE REPUTATION of {about} passed away this week after a short argument. No flowers.',
  ] },
  warning: { label: 'Warning', texts: [
    'WARNING: {about} has started a podcast. Stay indoors.',
    'WARNING: {about} has learned one card trick and is looking for people.',
  ] },
  congratulations: { label: 'Congratulations', texts: [
    'CONGRATULATIONS to {about} on getting through a whole door first time.',
    'WELL DONE {about}, who has finally returned the casserole dish. Allegedly.',
  ] },
  job: { label: 'Job offer', texts: [
    'JOB OFFER for {about}: scarecrow, night shifts. Own hat an advantage.',
    'HIRING: {about}, to stand near a puddle and warn people. Unpaid, outdoors.',
  ] },
  missed: { label: 'Missed connection', texts: [
    'YOU: {about}, arguing with a parking meter. ME: {by}. The meter won.',
    'TO {about}: you held the door, then would not let go. Please let go. {by}.',
  ] },
  denial: { label: 'Public denial', texts: [
    '{about} wishes to deny everything, especially the part with the swan.',
    'For the record, {about} was never in the fountain and left it voluntarily.',
  ] },
};

const CAPTIONS = [
  '{name}, photographed without being asked.', '{name}. File photo. The file is thick.', 'Pictured: {name}, or a very close relative.',
  '{name}, shortly before declining to comment.', 'Our artist was given ten seconds with {name}.', '{name}, seen here holding still for once.',
  '{name}, who asked for the other side.',
];

const ADVERTS = [
  'CHAIR, STOLEN from garden. Plain. White. We are not coping.',
  'THE COUNCIL reminds residents that the fountain is not a bath.',
  'FOUND: one glove. It has been through things. Apply within.',
  'PARISH MEETING moved to the shed. Bring your own grievance.',
  'FOR HIRE: man to sigh at your brickwork. Day rate.',
  'WOULD whoever took the roundabout sign please explain why.',
  'FOR SALE: wedding dress. Worn once by mistake. Cash only, no stories.',
  'LOST: small brass key. If it opens your flat, we need to talk.',
  'FOUND: notebook full of apologies to strangers. Pick up after lunch.',
  'WANTED: someone to nod firmly during a phone call with my bank. £15.',
  'FOR HIRE: guest who leaves parties early so everyone else feels brave.',
  'NOTICE: the communal kettle is not a soup pot. Trevor knows why.',
  'FOR SALE: mirror that flatters only on weekdays. No returns on Sundays.',
  'LOST: left slipper. Still warm at 8am, which worries the family.',
  'FREE TO GOOD HOME: collection of jars saved for a day that never came.',
  'NOTICE: whoever keeps watering the plastic fern, please stop. It is thriving.',
  'LOST: gold ring near the canal. If found, tell Gary you saw nothing.',
  'FOR SALE: tent. Sleeps four optimists or one realistic adult.',
  'WANTED: witness to prove I attended the charity walk. Mud photo provided.',
  'FOR SALE: second-hand umbrella. Turns inside out as a cry for help.',
  'FOR HIRE: calm voice to read your electricity bill out loud. Bring tea.',
  'WANTED: flatmate who pays rent, locks the door, and dislikes eye contact.',
  'FOR SALE: piano. Heavy enough to end two friendships during the move.',
  'NOTICE: do not feed the swans on South Path. They remember faces.',
  'FOR HIRE: relative to attend your graduation and clap at the wrong time.',
  'FOR SALE: running shoes. Never run in. Worn only to answer the door.',
  'FOR SALE: encyclopaedia set, 1984. Missing V because of an argument.',
  'OFFER: fake phone calls during awkward dates. Ring twice for emergency.',
  'WANTED: someone tall to reach the top shelf and lie about my height.',
  'FOUND: dentures beside the park bench. Owner may bite to claim them.',
  'FOR SALE: bedside lamp. Flickers softly whenever you tell a small lie.',
  'FOR HIRE: friend to sit in your passenger seat and warn you about kerbs.',
  'FOR SALE: lawnmower. Starts on the ninth pull or after strong swearing.',
  'WANTED: pen pal who replies within six weeks and never asks about work.',
  'FOUND: silver locket containing a cut-out photo of a nicer kitchen.',
  'FOR SALE: canoe. Small hole easily fixed by paddling slightly faster.',
  'FREE: half a tin of beige paint. Match it to your personality.',
];

// Small news that needs nobody to have done anything.
const FILLERS = [
  'Garden chair still missing, day nine. Family asks for privacy and a chair.',
  'Council votes to paint the bench. Second vote due on which end first.',
  'Heron stands in car park for six hours. Traffic wardens issue it a ticket.',
  'Library fines waived for one man who returned a book and could not stop crying.',
  'Fog delays the fog warning.',
  'Village clock now correct twice a day, up from none.',
  'Man reports suspicious hedge. Hedge declines to move.',
  'Bakery queue mistaken for protest, adopts demands.',
  'Swan appointed acting postmaster. Post down, morale up.',
  'Local bin voted bin of the year. Other bins demand a recount.',
  'Ghost at the town hall complains about the heating.',
  'Police recover stolen traffic cone and hold a press conference.',
  'Town fountain switched off after too many people wished for fewer bills.',
  'Dog walker reports her poodle only judges cyclists from the left kerb.',
  'Town\'s only traffic light stayed red for an hour to collect its thoughts.',
  'Man fined for littering after dropping a receipt for his littering fine.',
  'Council replaces rusted sign reading \'Mind the gap\' with a slightly larger gap.',
  'Book club celebrates five years of talking about everything except the book.',
  'Local runner finishes fourth in a three-person race after getting lost twice.',
  'Memorial sundial updated to read: \'He hated bright afternoons too\'.',
  'Local man spends Tuesday apologising to automatic doors that opened too soon.',
  'Charity shop stops accepting jigsaw puzzles with a note saying \'almost complete\'.',
  'Bus stop bench repaired using tape that politely asks you not to sit.',
  'Local theatre cancels murder mystery after someone guessed it in the queue.',
  'Town noticeboard now has more pins than notices, mostly pinned to each other.',
  'School sports day awards medals for \'trying to find the exit politely\'.',
  'Bridge closed for two days while engineers decide if that crack is new.',
  'Community garden bans mint after it tried to conquer the car park.',
  'Pedestrian crossing beeps aggressively to rush people who were already running.',
  'Ice cream van plays its jingle at 6am to remind residents of lost youth.',
  'Parking meter eats a pound coin, displays a smiley face, and goes dark.',
  'Man claims his satnav hates him after it directed him into a ditch.',
  'Window cleaner admits he mainly stares in to check which lamps are nice.',
  'Town pond drained for cleaning, revealing seven bikes and one golf trolley.',
  'Pet shop puts a sign on the goldfish tank saying \'they remember last week\'.',
  'Cinema stops showing trailers after three regulars cheered at the adverts.',
  'High street cash machine refuses to give money before 9am out of principle.',
  'Woman keeps receiving postcards from a holiday she definitely never booked.',
  'Roundabout renamed after the fifth driver drove straight across the grass.',
  'Town hall door sticks in winter, trapping complaints neatly outside.',
  'Survey finds most residents would rather move out than move the bins.',
  'Man buys binoculars to watch birds, ends up judging the neighbours\' blinds.',
  'Harbour seagull steals a meat pie and circles slowly to maintain dominance.',
  'Furniture shop labels a wobbly table \'rustic tilt\' and doubles the price.',
  'Man builds treehouse for his kids, then installs a lock on the ladder.',
  'Woman leaves one-star review of the sunset for ending far too quickly.',
  'Antique shop puts \'do not touch\' on everything, including the doorbell.',
  'Queue outside the bank turns out to be three people just avoiding rain.',
  'Supermarket self-checkout sighs audibly when asked to weigh a single lime.',
  'Annual town photo delayed because nobody could agree who looks cheerful.',
];

const FOOTERS = [
  'The Daily Crumb regrets any errors and several of the facts.',
  'Corrections may be shouted through the letterbox after nine.',
  'If you saw something, please describe it to us with more drama.',
  'No geese were consulted in the making of this edition.',
  'Printed on paper the council cannot account for.',
  'Our lawyer has read this page. She has not stopped.',
  'All names changed to protect the mildly guilty.',
  'Errors will be denied until proven twice.',
  'Do not use this paper to wrap fish. Fish deserve better.',
  'Our editor is off today. So are our standards.',
  'If you see yourself here, please keep it to yourself.',
  'Funded by small ads and pure stubbornness.',
  'The Daily Crumb apologises in advance for page two.',
  'Corrections appear next year in very tiny print.',
  'One printer broke to bring you these headlines.',
  'Verified by a man who nodded twice.',
  'Our sources remain anonymous, even to us.',
  'Delivered damp since 1974.',
  'Still cheaper than learning the truth.',
  'Ink may rub off on your hands and your morals.',
  'Any likeness to real towns is deeply unfortunate.',
  'Please pass this paper on. We cannot afford reprints.',
  'Sub-editors work by candlelight and spite.',
  'Not responsible for sudden sighs at breakfast.',
  'Fact-checked during a fire drill.',
  'The crossword has no answers. Neither do we.',
  'Best read while pretending to be busy.',
  'Letters to the editor are shredded warmly.',
  'If this page is blank, you got the good one.',
  'We asked for comment. Everyone hung up.',
  'Do not believe the horoscope. It holds grudges.',
  'The Daily Crumb: news you almost needed.',
  'Missing pages are sold separately for a fee.',
  'Thank you for reading past the useful parts.',
];

// The small box beside the title.
const EDITIONS = [
  'DAILY EDITION', 'LATE EDITION', 'SOBER EDITION', 'FINAL WARNING',
  'DAMP EDITION', 'RUDE EDITION', 'TIRED EDITION', 'BLURRY PRINT', 'LOUD EDITION',
  'WRONG PAPER', 'STILL HERE', 'NO COMMENT', 'RUSHED COPY', 'BAD TIMING',
  'USED EDITION', 'LAST ATTEMPT', 'BLAME STEVE', 'SAD EDITION', 'ONLY EDITION',
  'SOUR EDITION', 'DRAFT THREE', 'NO APOLOGIES', 'FINE I GUESS', 'READ QUICKLY',
  'DO NOT FOLD', 'MOSTLY TRUE', 'ZERO SOURCES', 'QUIET ISSUE', 'WE TRIED',
];

// The lead on a day when nobody here did anything. Told in turn, so none comes back before all the others.
/** @type {{ h: string, s: string, story: string[], total: string }[]} */
const QUIET = [
  {
    h: 'MAN WHO SAID "NO RUSH" MEANT IT',
    s: 'He has been waiting for a plumber since spring',
    story: [
      'A resident who told a plumber there was no rush has now been in the bath for seven months.',
      'The plumber confirms he got the message and respects it. The bath is said to be coping better than the man.',
    ],
    total: '7 months, water now cold',
  },
  {
    h: 'TOWN CLOCK STOPS, NOBODY LATE',
    s: 'Productivity unchanged, says man asleep on desk',
    story: [
      'The town clock stopped on Tuesday and was noticed on Friday, by a pigeon.',
      'The council has formed a working group to find out what time it is. It meets at the usual time.',
    ],
    total: '3 days lost, none missed',
  },
  {
    h: 'SELF-HELP AUTHOR ASKS FOR HELP',
    s: '"You Only Need You" now has a co-writer',
    story: [
      'The author of nine books about needing nobody was found on Monday shouting from inside a jumper.',
      'Two readers freed him. Both say it has changed how they feel about chapter four.',
    ],
    total: '9 books, 1 way out',
  },
  {
    h: 'FUNERAL GOES WELL, ASKED BACK',
    s: 'Family of the deceased leaves four stars',
    story: [
      'A local undertaker has received his first repeat booking, and says he did not like to ask.',
      'One star was taken off for parking. The guest of honour did not leave a review, which the firm calls normal.',
    ],
    total: '4 stars, 1 for the sandwiches',
  },
  {
    h: 'GYM LOSES MEMBER, KEEPS PAYMENTS',
    s: 'He died in 2019 and is on the premium plan',
    story: [
      'A gym has written to a former member to say it misses him and has put up his fee.',
      'To cancel, he must appear in person with identification. His widow calls it the longest he has stuck with anything.',
    ],
    total: '84 months, 2 visits',
  },
  {
    h: 'SMART FRIDGE STOPS SPEAKING TO OWNER',
    s: 'It has seen what happens at 3 a.m.',
    story: [
      'A fridge bought for its conversation has gone quiet, apart from one long sigh when the cheese is opened.',
      'The maker says this is a feature. The scales in the bathroom are understood to have been told.',
    ],
    total: '1 fridge, disappointed',
  },
  {
    h: 'MEETING COULD HAVE BEEN NOTHING',
    s: 'Eleven attend, none can say why',
    story: [
      'A two-hour meeting ended on Monday with a plan to hold a shorter one about how long it was.',
      'Minutes were taken and have not been given back. One man is still on mute and believes it went well.',
    ],
    total: '22 hours of human life',
  },
  {
    h: 'GHOST LEAVES RENTED FLAT OVER DAMP',
    s: '"I am dead, not desperate," says spirit',
    story: [
      'A ghost has moved out of a one-room flat after ninety years, blaming the damp and the new rent.',
      'The landlord has kept the deposit and lists the flat as "recently freed from history". Viewings are by queue.',
    ],
    total: '90 years, deposit withheld',
  },
  {
    h: 'THERAPIST SAYS "WOW" OUT LOUD',
    s: 'Session continues, tone different',
    story: [
      'A therapist with thirty years of training said "wow" on Wednesday and then wrote for a long time.',
      'The client reports feeling heard. The therapist has booked an appointment with a therapist.',
    ],
    total: '50 minutes, 1 wow',
  },
  {
    h: 'HONEST CV GETS MAN HIRED BY MISTAKE',
    s: '"I will be fine until March," it said',
    story: [
      'Under strengths he wrote "arrives". Under weaknesses he attached a second page.',
      'The company says it was the first application it had finished reading. It is now March.',
    ],
    total: '1 job, for now',
  },
  {
    h: 'WEDDING SPEECH ENTERS SECOND DAY',
    s: 'The best man has reached primary school',
    story: [
      'Guests at a local wedding have been allowed out in pairs to move their cars.',
      'The couple are said to be growing apart. The band has aged.',
    ],
    total: '31 hours, 1 good joke',
  },
  {
    h: 'HAUNTED DOLL RETURNED TO SHOP',
    s: 'It kept talking about its podcast',
    story: [
      'A doll sold as cursed has been brought back by a family who say they could live with the blood.',
      'The shop has offered store credit or a quieter doll. The podcast is about mindset.',
    ],
    total: '1 doll, 140 episodes',
  },
  {
    h: 'LOCAL PSYCHIC SURPRISED BY BILL',
    s: 'Electricity company says it sent signs',
    story: [
      'A clairvoyant sat in the dark on Thursday, saying nobody could have seen it coming.',
      'Her customers have been told that their futures are postponed. Refunds were predicted, wrongly.',
    ],
    total: '3 reminders, 0 visions',
  },
  {
    h: 'DOG PROMOTED ABOVE STAFF',
    s: 'He was the only one who came when called',
    story: [
      'An office dog has been made head of department after a review of who seemed pleased to be there.',
      'He has cancelled all meetings and buried the quarterly report. Morale is up, and so is a carpet.',
    ],
    total: '1 good boy, full pension',
  },
  {
    h: 'MAN READS TERMS, IS NEVER THE SAME',
    s: 'He now lives in a wood and pays cash',
    story: [
      'A man who read all the terms and conditions of a torch app has asked his family not to use his name.',
      'Lawyers for the torch say he agreed to the wood in section 14.',
    ],
    total: '212 pages, 1 torch',
  },
  {
    h: 'OLDEST RESIDENT REVEALS SECRET: SPITE',
    s: 'She is waiting for three more people',
    story: [
      'A woman turning 104 credits her long life to a list on the fridge with most of the names crossed out.',
      'She eats what she likes and goes to every funeral. Asked about regrets, she looked at our reporter\'s watch.',
    ],
    total: '104 years, 3 names left',
  },
  {
    h: 'BURGLAR LEAVES MONEY OUT OF PITY',
    s: 'He also did the washing-up',
    story: [
      'A student came home to find nothing missing and forty in cash under a note saying "mate".',
      'Police are treating it as the saddest break-in of the year. The burglar has asked for updates.',
    ],
    total: '40 in cash, 1 clean pan',
  },
  {
    h: 'ESCAPE ROOM TEAM ASKS TO STAY',
    s: 'It was quiet and nobody could ring them',
    story: [
      'Four parents locked in a cellar for an hour solved it in nine minutes and told no one.',
      'Staff found them asleep under a fake skeleton. They have booked every Saturday until 2031.',
    ],
    total: '4 parents, 51 minutes of peace',
  },
  {
    h: 'DIET STARTS MONDAY, MONDAY RESIGNS',
    s: 'The day cites years of pressure',
    story: [
      'After decades of being given everybody\'s diets, Monday has handed in its notice.',
      'Tuesday has been offered the work and is said to be eating. The week will limp on with six.',
    ],
    total: '52 fresh starts, 0 finished',
  },
  {
    h: 'CHAIR FROM FLAT-PACK WINS ART PRIZE',
    s: 'It was meant to be a wardrobe',
    story: [
      'Judges praised its rage and asked about the eleven screws left over. The artist asked them to leave.',
      'The work is called "Page 6". It has collapsed twice and each time gained in value.',
    ],
    total: '11 screws, 1 marriage',
  },
  {
    h: 'HITMAN LEAVES TRADE OVER PAPERWORK',
    s: '"The killing I could live with," he says',
    story: [
      'A hired killer has retired after being told to send his invoices through the new portal.',
      'It logged him out nine times. He says that in twenty years he had never before felt anger at work.',
    ],
    total: '20 years, 1 forgotten password',
  },
  {
    h: 'CAT ADMITS IT KNEW ITS NAME',
    s: '"I was busy," says cat of eleven years',
    story: [
      'A cat has confirmed that it heard every word, including the ones about its weight.',
      'It would not take questions and pushed the microphone off the table while looking at it.',
    ],
    total: '11 years, 1 microphone',
  },
  {
    h: 'PLANE LANDS ON TIME, PASSENGERS PANIC',
    s: 'Many had planned a whole evening of anger',
    story: [
      'Two hundred people stood in a corridor on Sunday with nothing to complain about.',
      'The airline has apologised and lost some luggage. Normal service is felt to have resumed.',
    ],
    total: '0 minutes late, 41 bags',
  },
  {
    h: 'CULT STRUGGLES TO FIND FREE EVENING',
    s: 'The end of the world is moved to the 14th',
    story: [
      'A doomsday group has put off the apocalypse for a fourth time because Janet has pilates.',
      'The leader says faith is easy and calendars are hard. Members should bring a robe and something for the table.',
    ],
    total: '1 apocalypse, 4 dates',
  },
  {
    h: 'LIBRARY BOOK RETURNED AFTER 42 YEARS',
    s: 'It arrived with a note criticising the ending',
    story: [
      'A paperback borrowed in 1984 has been posted back through the library slot with exact change attached in a brown bag.',
      'The borrower left a short note saying the ending felt rushed and asked whether the author had ever faced consequences for it.',
    ],
    total: '1 book, £418.50 in fines',
  },
  {
    h: 'DENTIST INTRODUCES SILENCE FEE',
    s: 'Patients must pay extra to avoid answering questions',
    story: [
      'A local dental practice now charges twelve pounds for a quiet check-up after staff grew tired of hearing nods interpreted as facts.',
      'Those who decline the fee must describe their entire weekend clearly while holding four metal instruments in the back of the mouth.',
    ],
    total: '£12 per quiet visit',
  },
  {
    h: 'PARCEL TOURS THREE COUNTRIES FIRST',
    s: 'A doormat bought locally stopped briefly in Madrid',
    story: [
      'A woman living two streets from the depot watched her tracking map send a small box to two ports and an airfield before returning home.',
      'Depot staff said the doormat needed fresh air and billed her three extra pounds for cultural experience it gained along the route.',
    ],
    total: '1 doormat, 2,400 miles',
  },
  {
    h: 'MAN WINS BACK HIS OWN COAT AT RAFFLE',
    s: 'He had donated it to the hall three weeks earlier',
    story: [
      'Trevor Potts spent twenty pounds on raffle tickets before claiming a faded navy jacket he recognised from his own front hallway.',
      'Organisers refused a refund, noting the coat now smelled slightly of biscuits and could technically count as a refurbished prize.',
    ],
    total: '£20 spent, 1 old coat',
  },
  {
    h: 'POTHOLE GIVEN BIRTHDAY CAKE BY STREET',
    s: 'Residents say it has lasted longer than most shops',
    story: [
      'Families on Station Lane gathered around a crater outside number nine to mark its third year without a single repair visit.',
      'A spokesperson explained that filling it now would erase local history and hurt two frogs who have built modest lives inside.',
    ],
    total: '3 years old, 11 tyres lost',
  },
  {
    h: 'GALLERY SELLS WET FLOOR SIGN FOR £900',
    s: 'Cleaner asks for it back before the evening shift',
    story: [
      'A yellow warning cone left near the gallery stairs was praised by critics as a bold comment on balance and modern loneliness.',
      'A collector bought it on the spot while the caretaker spent forty minutes mopping beside a framed card declaring the puddle finished.',
    ],
    total: '1 cone, £900, 1 damp hall',
  },
  {
    h: 'LOST PROPERTY RUNS OUT OF SHELVES',
    s: 'Staff blame ninety black umbrellas and one kayak',
    story: [
      'The town depot says nobody has claimed a single item since March, apart from a man who returned two hours later to leave his hat.',
      'Officials have no idea how the kayak arrived through the revolving door, and say its owner may collect it if he shows paddle skills.',
    ],
    total: '90 umbrellas, 1 kayak',
  },
  {
    h: 'MAGICIAN LOSES UNCLE AT BIRTHDAY PARTY',
    s: 'Trick worked too well, says relieved family',
    story: [
      'A local magician pulled a sheet over a guest named Keith during a Saturday party, leaving behind only a loud cough and a folding fan.',
      'Police closed the file after Keith texted from a coastal caravan park saying he had finally found the peace the trick promised.',
    ],
    total: '1 uncle missing, 0 complaints',
  },
  {
    h: 'FARM SCARECROW GRANTED STRESS LEAVE',
    s: 'Crows reportedly began mocking its jacket',
    story: [
      'A farmer took down his veteran scarecrow for a fortnight after noticing flocks had started sitting on its shoulders to eat berries.',
      'It has been replaced by an old ironing board wearing a stern hat, which the farmer says conveys far clearer boundaries.',
    ],
    total: '14 days off, 0 crows scared',
  },
  {
    h: 'OPTICIAN PRESCRIBES BLURRIER LENSES',
    s: 'Patient asked to stop seeing fine print so clearly',
    story: [
      'A local optician offered gently clouded glasses to a customer who complained that his new prescription made bank letters readable.',
      'Early trials show clients feel noticeably calmer on the high street when they cannot read shop prices from across the road.',
    ],
    total: '20/20 vision, 0/10 mood',
  },
  {
    h: 'SHED LISTED AS COSY GARDEN RETREAT',
    s: 'Rent excludes electricity, water, and standing up',
    story: [
      'An estate agent has advertised a timber shed behind Mill Lane as an intimate studio ideal for someone with modest elbows.',
      'The listing highlights immediate garden access and notes that the leaking roof creates a soothing natural soundtrack in autumn.',
    ],
    total: '£850 a month, no hinges',
  },
  {
    h: 'OFFICE LIFT REFUSES TO MOVE IN SILENCE',
    s: 'It stops between floors until someone speaks',
    story: [
      'Workers in a four-storey office block say a software update forces the lift to play loud throat-clearing sounds during awkward rides.',
      'A memo advises staff to mention the weekend or weather inside the doors, which has led most employees to start taking the stairs.',
    ],
    total: '4 floors, 0 eye contact',
  },
  {
    h: 'BUS DRIVER SKIPS HESITANT JOGGERS',
    s: 'Passengers must run with visible intent, says firm',
    story: [
      'The number 14 bus now leaves the stop early if anyone approaching looks uncertain about whether they truly want to catch it.',
      'Drivers say they have grown tired of waiting for brisk walkers who suddenly slow down and pretend they were only stretching.',
    ],
    total: '14 stops, 0 half-runs',
  },
  {
    h: 'DRY CLEANER RETURNS SOMEONE\'S ALIBI',
    s: 'Pocket contained two tickets and a nervous note',
    story: [
      'A man collecting his grey suit found a train stub from Bristol and a short apology addressed to someone who hates surprises.',
      'The shop admits the rack labels faded in the steam and offered ten per cent off the next clean plus a polite silence forever.',
    ],
    total: '1 suit swapped, 2 secrets',
  },
];

// The lead when the news is about money and nobody in particular. The news itself is the first paragraph.
/** @type {Record<'lottery' | 'market', { h: string[], s: string[], color: string[], total: string[] }>} */
const MONEY = {
  lottery: {
    h: ['LOTTERY MAKES THE FRONT PAGE', 'THE DRUM HAS BEEN SPUN, OR WILL BE', 'TOWN LOOKS AT SMALL PIECE OF PAPER', 'HOPE STILL ON SALE FOR 100 BREAD'],
    s: ['The odds are printed on the ticket, very small', 'Several people have already spent it', 'The drum has been oiled and will not comment', 'A man says he has a system, his wife says otherwise'],
    color: [
      'The house keeps five tickets of its own and has never once looked excited.',
      'Experts advise against choosing a lucky number. The numbers have asked for the same.',
      'One resident has practised looking surprised so long that he now cannot stop.',
      'The odds are better than those of being thanked for holding a door.',
    ],
    total: ['One ticket, one dream, no refund', 'Winnings may cause cousins'],
  },
  market: {
    h: ['MARKET DOES SOMETHING, EXPERTS POINT', 'MONEY MOVES, NOBODY SAW WHERE', 'INVESTORS ASKED TO BREATHE', 'FINANCE PAGE ESCAPES TO THE FRONT'],
    s: ['Analysts had predicted this, and also the opposite', 'A man in a vest was seen running', 'The line on the chart has been spoken to', 'Our finance editor is under the desk and well'],
    color: [
      'An analyst called it a correction. Asked what had been wrong before, he left by the window.',
      'Traders are calm, in the sense that they have stopped moving.',
      'Those who bought low and sold high are asked to stop telling people.',
      'The exchange reminds investors that money is not everything, and lately not even money.',
    ],
    total: ['Past results were also a surprise', 'Up, down, or both by morning'],
  },
};

// Under the picture when the story has nobody from this server in it.
const STRANGERS = [
  'An eyewitness. He saw nothing.', 'Our reporter, before the story.', 'A man who was asked to stand here.', 'Not involved, but keen.',
  'The expert we could afford.', 'A passer-by, passing by.', 'Sources close to the matter.', 'Picture from another article.',
  'The source. He now denies it.', 'Pictured: a man avoiding eye contact.',
  'Our unpaid intern, seen blinking.', 'The person who knew the shortcut.',
  'A neighbour, declining to comment loudly.', 'Caught mid-sigh outside the bank.',
  'The winner. He wanted a voucher.', 'A passer-by who picked the wrong street.',
  'Staff member of the month by default.', 'He brought the ladder. Nobody asked.',
  'The sole subscriber who still complains.', 'Unrelated to the story, just looked busy.',
  'Our photographer\'s only willing cousin.', 'A consultant hired to look worried.',
  'Pictured shortly before dropping his pen.', 'The man who keeps moving the cones.',
  'He said yes before reading the letter.', 'Last seen pointing at the wrong cloud.',
  'Not the suspect. Just owns a similar coat.',
];
const STRANGER_LOOKS = ['toast', 'bagel', 'croissant', 'butter', 'rye', 'pretzel', 'cinnamon', 'french'];

module.exports = { DESKS, EDITIONS, MONEY, QUIET, STRANGERS, STRANGER_LOOKS, NOTICES, CAPTIONS, ADVERTS, FILLERS, FOOTERS };
