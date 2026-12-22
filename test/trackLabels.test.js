const test = require('node:test');
const assert = require('node:assert/strict');
const { formatTrackAuthor, formatTrackLabel, formatTrackTitle } = require('../src/music/trackLabels');

const track = (author, title) => ({ info: { author, title } });

test('the artist is named once', () => {
  const cases = [
    ['Daft Punk', 'Harder, Better, Faster', 'Harder, Better, Faster', 'Daft Punk - Harder, Better, Faster'],
    ['Daft Punk', 'Daft Punk - One More Time', 'One More Time', 'Daft Punk - One More Time'],
    ['DaftPunkVEVO', 'Daft Punk - One More Time', 'One More Time', 'DaftPunkVEVO - One More Time'],
    ['Daft Punk - Topic', 'One More Time', 'One More Time', 'Daft Punk - One More Time'],
    ['Queen', 'Queen & David Bowie - Under Pressure', 'Queen & David Bowie - Under Pressure', 'Queen & David Bowie - Under Pressure'],
    ['Daft Punk', 'Daft Punk ft. Pharrell - Get Lucky', 'Get Lucky', 'Daft Punk - Get Lucky'],
    ['Some Channel', 'Daft Punk - Aerodynamic', 'Daft Punk - Aerodynamic', 'Some Channel - Daft Punk - Aerodynamic'],
    ['Halsey', 'Without Me - Live', 'Without Me - Live', 'Halsey - Without Me - Live'],
    ['周杰倫', '周杰倫 - 晴天', '晴天', '周杰倫 - 晴天'],
    ['Unknown', 'demo', 'demo', 'demo'],
  ];
  for (const [author, title, shown, label] of cases) {
    assert.equal(formatTrackTitle(track(author, title)), shown, title);
    assert.equal(formatTrackLabel(track(author, title)), label, title);
  }
  assert.equal(formatTrackAuthor(track('Daft Punk - Topic', 'x')), 'Daft Punk');
  assert.equal(formatTrackLabel(null), 'Unknown title');
});
