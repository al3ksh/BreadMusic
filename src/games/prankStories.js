// @ts-check
// Everything a prank can say. The invoices take themselves very seriously, and nobody has to pay them.

/** What a yard sign can say. In capitals, at most eight letters to a word and three lines on the board. */
const SIGNS = {
  honk: 'HONK IF THEY OWE YOU',
  museum: 'MUSEUM OF BAD IDEAS',
  court: 'AS SEEN IN COURT',
  adult: 'NO ADULT LIVES HERE',
  toilet: 'PUBLIC TOILET INSIDE',
  choices: 'MIND THE LIFE CHOICES',
  feed: 'DO NOT FEED THE OWNER',
  mud: 'FREE MUD BRING A SPOON',
  geese: 'SOLD TO THE GEESE',
  figuring: 'STILL FIGURING IT OUT',
};

/** The label next to the goose, short enough to stay out of its way. */
const GOOSE_CAPTIONS = [
  'It lives here now.', 'Please avoid eye contact.', 'It is not with us.', 'It counted your money.',
  'It would like a word.', 'It says it is staff.', 'It has read your messages.', 'Legally, this is a door.',
];

/** @type {[name: string, trade: string][]} */
const COMPANIES = [
  ['Grudge & Nephews', 'Resentment, wholesale and retail'],
  ['Bureau of Unrequested Services', 'You did not call. We came anyway.'],
  ['Pigeon Hindsight Ltd', 'Consulting, mostly from above'],
  ['The Department of Vibes', 'Inspections without warning'],
  ['Moist Holdings', 'Please do not ask what we hold'],
  ['Ominous Van Rentals', 'Parked outside since Monday'],
  ['The Institute for Doors', 'Open, closed and undecided'],
  ['Damp Cellar Partners', 'Handshakes by appointment'],
  ['Regional Goose Authority', 'The geese do not take calls'],
  ['Fog & Fog Solicitors', 'Both partners are missing'],
  ['National Shrug Service', 'We do not know either'],
  ['Left Sock Recovery Agency', 'Right socks are handled elsewhere'],
  ['Society for Staring', 'Founded before you noticed'],
  ['Three Raccoons in a Coat', 'One adult, trading as normal'],
];

/** @type {[text: string, amount: number][]} */
const LINE_ITEMS = [
  ['Standing near our van, 2 hours', 340],
  ['Emotional damage to a parking meter', 215],
  ['Rental of one opinion, returned in poor condition', 180],
  ['Breathing our air, premium tier', 99],
  ['Advice from a man called Gary, unsolicited', 450],
  ['Eye contact, unscheduled', 75],
  ['Cold storage of your reputation', 640],
  ['Goose liaison officer, night rate', 510],
  ['Explaining the previous charge', 60],
  ['Adding this line', 5],
  ['Thinking about you, per hour, reluctantly', 130],
  ['Removal of a smell we agreed not to discuss', 870],
  ['Replacement swan, like for like', 1250],
  ['Applause, light, sarcastic', 40],
  ['Walking in with confidence you had not paid for', 320],
  ['Damage to the fourth wall', 404],
  ['One ladder, for emotional support', 290],
  ['Nodding while you talked, 45 minutes', 225],
  ['Silence. We can start again at any time.', 500],
  ['Late fee, for being early', 35],
  ['Courier who could not find you and is now lost too', 610],
  ['Cancelling your subscription to the moon', 88],
  ['Moral high ground, ground rent', 730],
  ['Rescuing a spreadsheet from your ideas', 365],
  ['Use of the word "basically", bulk rate', 144],
  ['Haunting, first month', 313],
  ['Ghost did not turn up, call-out fee', 90],
  ['Two chairs. You know what you did.', 260],
  ['Stairs, up only', 120],
  ['Printing this invoice in colour, by accident', 17],
  ['Therapy for the raccoon who went through your bins', 480],
  ['Witness, paid to look the other way', 550],
  ['The other way, rental', 55],
  ['Loading screen, handmade', 200],
  ['Telling your houseplant the truth', 160],
  ['Meeting that could have been an email', 395],
  ['Email that could have been nothing', 396],
  ['Checking that your fridge light goes off. It does not.', 70],
  ['Background characters, weekdays only', 110],
  ['Insurance against this invoice, expired', 240],
  ['Mystery', 777],
  ['Lawyer looked at the file and sighed, 0.2 hours', 690],
  ['Emergency quiche, uneaten', 185],
  ['Forgetting your search history, on request', 950],
  ['Parking, for the elephant in the room', 420],
  ['Unlicensed whistling in a built-up area', 65],
  ['Returning your call, in spirit', 45],
  ['Weather, partial use', 101],
  ['Reading the terms and conditions to you, as a threat', 300],
  ['Goodwill, out of stock', 0],
];

const FINE_PRINT = [
  'Paying this invoice is not possible. People have tried. We moved offices.',
  'Disputes may be shouted into any hedge between nine and five.',
  'By reading this you have agreed to nothing, which is more than most people manage.',
  'This document has no legal value. It has a little sentimental value.',
  'If you did not receive these services, neither did we.',
  'Keep this for your records, or eat it. Both are equally binding.',
  'Our accountant is three pigeons, and they stand by every figure.',
  'Prices include tax. The tax is included separately.',
  'Unpaid invoices are framed and hung in the hallway. It looks lovely.',
  'Please do not reply to this invoice. It gets attached.',
  'All goods remain the property of the company, which remains a shed.',
  'Any errors are deliberate and have been charged for.',
  'The resemblance to a real invoice was the expensive part.',
  'Terms apply, but not to this, and not to you.',
];

/** Rubber stamps. Whichever one it gets, the page still says further down that nobody has to pay. */
const STAMPS = ['VOID ON ARRIVAL', 'NOBODY OWES THIS', 'LEGALLY A DRAWING', 'APPROVED BY A GOOSE', 'FILED UNDER "NO"', 'DO NOT PAY'];

/** Who signs for the company, and with what: a pen, a cross or a foot. @type {[name: string, role: string, mark: 'loop' | 'peaks' | 'cross' | 'foot'][]} */
const SIGNATORIES = [
  ['P. Mildew', 'Deputy Head of Numbers', 'loop'],
  ['A goose', 'Acting Director', 'foot'],
  ['B. Wattle', 'Invoices and Regret', 'peaks'],
  ['The intern', 'Unpaid, like this invoice', 'cross'],
  ['V. Thimble', 'Accounts Imaginary', 'loop'],
  ['Somebody', 'Chief Somebody Officer', 'peaks'],
];

module.exports = { SIGNS, GOOSE_CAPTIONS, COMPANIES, LINE_ITEMS, FINE_PRINT, STAMPS, SIGNATORIES };
