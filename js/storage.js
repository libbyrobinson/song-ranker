const STORAGE_KEY  = 'song-ranker-v1';
const MAX_SESSIONS = 8;

function pickAlbumFields(album) {
  const { collectionId, collectionName, artistName, artworkUrl100, releaseDate } = album;
  return { collectionId, collectionName, artistName, artworkUrl100, releaseDate };
}

function pickTrackFields(t) {
  const { trackName, trackCensoredName, trackNumber, discNumber, trackTimeMillis, artworkUrl100 } = t;
  return { trackName, trackCensoredName, trackNumber, discNumber, trackTimeMillis, artworkUrl100 };
}

function loadSessions() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
  catch (_) { return []; }
}

function saveSession(session) {
  try {
    let sessions = loadSessions();
    const idx = sessions.findIndex(s => s.id === session.id);
    if (idx >= 0) sessions.splice(idx, 1);
    sessions.unshift({ ...session, savedAt: Date.now() });
    if (sessions.length > MAX_SESSIONS) sessions = sessions.slice(0, MAX_SESSIONS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch (_) { /* storage full or unavailable */ }
}
