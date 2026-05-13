const RECOMMENDED = [
  { artist: 'Noah Kahan',   album: 'The Great Divide', emoji: '🌲', collectionId: 1894998012 },
  { artist: 'Noah Kahan',   album: 'Stick Season',     emoji: '🍂', collectionId: 1689825326 },
  { artist: 'Taylor Swift', album: 'folklore',         emoji: '🌫️', collectionId: 1528111535 },
  { artist: 'Taylor Swift', album: 'evermore',         emoji: '🍁', collectionId: 1547316125 },
  { artist: 'boygenius',    album: 'the record',       emoji: '🎸', collectionId: 1666138312 },
];

async function loadRecommended() {
  const container = document.getElementById('recommended-pills');
  RECOMMENDED.forEach((rec, idx) => {
    const pill = document.createElement('div');
    pill.className = 'rec-pill';
    pill.id = `rec-pill-${idx}`;
    pill.innerHTML = `
      <div class="rec-pill-img-placeholder">${rec.emoji}</div>
      <div class="rec-pill-text">
        <span class="rec-pill-title">${escHtml(rec.album)}</span>
        <span class="rec-pill-artist">${escHtml(rec.artist)}</span>
      </div>`;
    pill.addEventListener('click', () => pickRecommended(rec, idx));
    container.appendChild(pill);
  });

  RECOMMENDED.forEach(async (rec, idx) => {
    try {
      const url  = `${ITUNES_BASE}/lookup?id=${rec.collectionId}&country=US`;
      const res  = await fetch(url);
      const data = await res.json();
      const albumInfo = data.results && data.results[0];
      if (albumInfo?.artworkUrl100) {
        const pill = document.getElementById(`rec-pill-${idx}`);
        if (!pill) return;
        const img = document.createElement('img');
        img.src = albumInfo.artworkUrl100;
        img.alt = '';
        pill.querySelector('.rec-pill-img-placeholder').replaceWith(img);
        pill._cachedAlbum = albumInfo;
      }
    } catch (_) {}
  });
}

async function pickRecommended(rec, idx) {
  const pill = document.getElementById(`rec-pill-${idx}`);
  if (pill) pill.classList.add('loading');

  let album = pill?._cachedAlbum;
  if (!album) {
    try {
      const url  = `${ITUNES_BASE}/lookup?id=${rec.collectionId}&country=US`;
      const res  = await fetch(url);
      const data = await res.json();
      album = data.results?.[0];
    } catch (_) {
      if (pill) pill.classList.remove('loading');
      searchStatus.textContent = 'Failed to load album. Check your connection and try again.';
      return;
    }
  }

  if (!album) {
    if (pill) pill.classList.remove('loading');
    searchStatus.textContent = `Couldn't load "${rec.album}". Try searching for it manually.`;
    return;
  }

  document.getElementById('recommended-section').style.display = 'none';
  await selectAlbum(album);
}
