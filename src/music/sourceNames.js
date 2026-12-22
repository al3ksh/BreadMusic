// @ts-check
function normalizeSourceName(info = {}) {
  const explicit = typeof info.sourceName === 'string' ? info.sourceName.trim() : '';
  if (explicit) return explicit;

  const uri = typeof info.uri === 'string' ? info.uri.toLowerCase() : '';
  if (uri.includes('youtube.com') || uri.includes('youtu.be')) return 'youtube';
  if (uri.includes('spotify.com')) return 'spotify';
  if (uri.includes('soundcloud.com')) return 'soundcloud';
  if (uri.includes('bandcamp.com')) return 'bandcamp';
  if (uri.includes('/api/uploads/')) return 'localUpload';
  return null;
}

function formatSourceLabel(value) {
  const source = String(value || 'unknown');
  const normalized = source.replace(/[\s_-]+/g, '').toLowerCase();
  const labels = {
    youtube: 'YouTube',
    spotify: 'Spotify',
    soundcloud: 'SoundCloud',
    deezer: 'Deezer',
    bandcamp: 'Bandcamp',
    applemusic: 'Apple Music',
    http: 'Direct link',
    localupload: 'Upload',
    unknown: 'Unknown',
  };
  return labels[normalized] || source.replace(/([a-z])([A-Z])/g, '$1 $2');
}

module.exports = { formatSourceLabel, normalizeSourceName };
