// ── State ──────────────────────────────────────────────────────────────────

let sorter           = null;
let currentAlbum     = null;
let albumArtUrl      = '';
let totalEstimate    = 0;
let currentSessionId = null;
let rankDecisionsBase = [];
let allTracks        = [];
let keeperIndex      = 0;
let keptTracks       = [];

// ── Search Screen ──────────────────────────────────────────────────────────

const searchInput  = document.getElementById('search-input');
const searchBtn    = document.getElementById('search-btn');
const searchStatus = document.getElementById('search-status');
const albumGrid    = document.getElementById('album-grid');

async function doSearch() {
  const q = searchInput.value.trim();
  if (!q) return;
  albumGrid.innerHTML = '<div class="loading-spinner"></div>';
  searchStatus.textContent = '';
  try {
    const albums = await searchAlbums(q);
    albumGrid.innerHTML = '';
    if (!albums.length) {
      searchStatus.textContent = 'No albums found. Try a different search.';
      return;
    }
    albums.forEach(album => {
      const card = document.createElement('div');
      card.className = 'album-card';
      const year = album.releaseDate ? new Date(album.releaseDate).getFullYear() : '';
      const art  = (album.artworkUrl100 || '').replace('100x100', '300x300');
      card.innerHTML = `
        <img src="${art}" alt="" loading="lazy" />
        <div class="album-card-info">
          <div class="album-card-title">${escHtml(album.collectionName)}</div>
          <div class="album-card-artist">${escHtml(album.artistName)}</div>
          <div class="album-card-year">${year}</div>
        </div>`;
      card.addEventListener('click', () => selectAlbum(album));
      albumGrid.appendChild(card);
    });
  } catch (_) {
    searchStatus.textContent = 'Search failed. Check your connection and try again.';
    albumGrid.innerHTML = '';
  }
}

searchBtn.addEventListener('click', doSearch);
searchInput.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });

// ── Recents ────────────────────────────────────────────────────────────────

function showRecents() {
  const sessions = loadSessions();
  const section  = document.getElementById('recents-section');
  const list     = document.getElementById('recents-list');

  if (!sessions.length) { section.style.display = 'none'; return; }

  section.style.display = '';
  list.innerHTML = '';

  sessions.forEach(session => {
    const album = session.album;
    const art   = album.artworkUrl100 || '';
    let statusHtml, btnsHtml;

    if (session.state === 'keeper') {
      const done  = session.keeperIndex || 0;
      const total = (session.allTracks || []).length;
      statusHtml = `<span class="recent-dot live"></span>Picking favourites · ${done} of ${total} tracks`;
      btnsHtml   = `
        <button class="btn recent-resume-btn" data-id="${session.id}">Resume</button>
        <button class="btn secondary recent-rerank-btn" data-id="${session.id}">Start over</button>`;
    } else if (session.state === 'ranking') {
      const done = (session.decisions || []).length;
      const est  = estimateComparisons((session.rankTracks || []).length);
      statusHtml = `<span class="recent-dot live"></span>Ranking · ${done} of ~${est} comparisons`;
      btnsHtml   = `
        <button class="btn recent-resume-btn" data-id="${session.id}">Resume</button>
        <button class="btn secondary recent-rerank-btn" data-id="${session.id}">Start over</button>`;
    } else {
      const n    = (session.ranked || []).length;
      statusHtml = `<span class="recent-dot done"></span>Ranked ${n} song${n !== 1 ? 's' : ''}`;
      btnsHtml   = `
        <button class="btn secondary recent-view-btn" data-id="${session.id}">View</button>
        <button class="btn secondary recent-rerank-btn" data-id="${session.id}">Re-rank</button>`;
    }

    const item = document.createElement('div');
    item.className = 'recent-item';
    item.innerHTML = `
      ${art ? `<img class="recent-art" src="${art}" alt="" />` : '<div class="recent-art-placeholder"></div>'}
      <div class="recent-info">
        <div class="recent-title">${escHtml(album.collectionName)}</div>
        <div class="recent-artist">${escHtml(album.artistName)}</div>
        <div class="recent-status">${statusHtml}</div>
      </div>
      <div class="recent-btns">
        ${btnsHtml}
        <button class="recent-remove-btn" data-id="${session.id}" title="Remove">✕</button>
      </div>`;
    list.appendChild(item);
  });

  list.querySelectorAll('.recent-resume-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = loadSessions().find(x => x.id === btn.dataset.id);
      if (s) resumeSession(s);
    });
  });
  list.querySelectorAll('.recent-view-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = loadSessions().find(x => x.id === btn.dataset.id);
      if (s) loadAndShowResults(s);
    });
  });
  list.querySelectorAll('.recent-rerank-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = loadSessions().find(x => x.id === btn.dataset.id);
      if (s) loadAndRerank(s);
    });
  });
  list.querySelectorAll('.recent-remove-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      try {
        const sessions = loadSessions().filter(s => s.id !== btn.dataset.id);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
      } catch (_) {}
      showRecents();
    });
  });
}

function resumeSession(session) {
  currentAlbum      = session.album;
  albumArtUrl       = session.albumArtUrl;
  currentSessionId  = session.id;
  allTracks         = session.allTracks || [];
  rankDecisionsBase = [];

  if (session.state === 'keeper') {
    keeperIndex = session.keeperIndex || 0;
    keptTracks  = session.keptTracks  || [];
    document.getElementById('keepers-not-enough').style.display = 'none';
    show('screen-keepers');
    renderKeeper();
  } else if (session.state === 'ranking') {
    keeperIndex = 0;
    keptTracks  = [];
    startRanking(session.rankTracks || [], session.decisions || []);
  } else {
    loadAndShowResults(session);
  }
}

function loadAndShowResults(session) {
  currentAlbum     = session.album;
  albumArtUrl      = session.albumArtUrl;
  currentSessionId = session.id;
  allTracks        = session.allTracks || [];
  renderResults(session.ranked || [], false);
}

function loadAndRerank(session) {
  currentAlbum      = session.album;
  albumArtUrl       = session.albumArtUrl;
  currentSessionId  = session.id;
  allTracks         = session.allTracks || [];
  keeperIndex = 0; keptTracks = []; rankDecisionsBase = []; sorter = null;
  showModeScreen(allTracks);
}

// ── Album Selection ────────────────────────────────────────────────────────

async function selectAlbum(album) {
  searchStatus.innerHTML = '<div class="loading-spinner"></div>';
  albumGrid.innerHTML    = '';
  try {
    const tracks = await getAlbumTracks(album.collectionId);
    if (tracks.length < 2) {
      searchStatus.textContent = "This album doesn't have enough tracks.";
      return;
    }
    currentAlbum     = album;
    albumArtUrl      = (album.artworkUrl100 || '').replace('100x100bb','600x600bb').replace('100x100','600x600');
    currentSessionId = String(album.collectionId);
    showModeScreen(tracks);
  } catch (_) {
    searchStatus.textContent = 'Failed to load tracks. Try again.';
  }
}

// ── Mode Screen ────────────────────────────────────────────────────────────

function showModeScreen(tracks) {
  allTracks = tracks;

  document.getElementById('mode-album-title').textContent  = currentAlbum.collectionName;
  document.getElementById('mode-album-artist').textContent = currentAlbum.artistName;
  document.getElementById('mode-all-btn').textContent      = `Rank all ${tracks.length} songs`;

  const wrap = document.getElementById('mode-art-wrap');
  wrap.innerHTML = '';
  if (albumArtUrl) {
    const img = document.createElement('img');
    img.className = 'mode-art'; img.src = albumArtUrl; img.alt = '';
    wrap.appendChild(img);
  } else {
    const ph = document.createElement('div');
    ph.className = 'mode-art-placeholder';
    wrap.appendChild(ph);
  }

  show('screen-mode');
}

document.getElementById('mode-all-btn').addEventListener('click',  () => startRanking(allTracks));
document.getElementById('mode-pick-btn').addEventListener('click', () => startKeeperPass());
document.getElementById('mode-back-btn').addEventListener('click', resetToSearch);

// ── Keepers Pass ───────────────────────────────────────────────────────────

function startKeeperPass() {
  keeperIndex = 0;
  keptTracks  = [];
  saveSession({
    id: currentSessionId, album: pickAlbumFields(currentAlbum), albumArtUrl,
    state: 'keeper', allTracks: allTracks.map(pickTrackFields),
    keeperIndex: 0, keptTracks: [],
  });
  document.getElementById('keepers-not-enough').style.display = 'none';
  show('screen-keepers');
  renderKeeper();
}

function renderKeeper() {
  if (keeperIndex >= allTracks.length) {
    if (keptTracks.length < 2) {
      document.getElementById('keepers-not-enough').style.display = 'block';
      return;
    }
    startRanking(keptTracks);
    return;
  }

  const track = allTracks[keeperIndex];
  const pct   = Math.round((keeperIndex / allTracks.length) * 100);

  document.getElementById('keepers-progress-bar').style.width  = pct + '%';
  document.getElementById('keepers-progress-text').textContent = `${keeperIndex + 1} of ${allTracks.length}`;

  const art = (track.artworkUrl100 || albumArtUrl || '').replace('100x100bb','600x600bb').replace('100x100','300x300');
  document.getElementById('keeper-bg').style.backgroundImage   = art ? `url(${art})` : '';
  document.getElementById('keeper-track-num').textContent      = track.trackNumber ? `Track ${track.trackNumber}` : '';
  document.getElementById('keeper-title').textContent          = track.trackName || track.trackCensoredName || '';
  document.getElementById('keeper-dur').textContent            = fmtDuration(track.trackTimeMillis);
  document.getElementById('keeper-card').className             = 'keeper-card';
}

function keeperChoose(keep) {
  if (keeperIndex >= allTracks.length) return;
  if (keep) keptTracks.push(allTracks[keeperIndex]);
  keeperIndex++;

  saveSession({
    id: currentSessionId, album: pickAlbumFields(currentAlbum), albumArtUrl,
    state: 'keeper', allTracks: allTracks.map(pickTrackFields),
    keeperIndex, keptTracks: keptTracks.map(pickTrackFields),
  });

  document.getElementById('keeper-card').classList.add(keep ? 'anim-keep' : 'anim-skip');
  setTimeout(renderKeeper, 260);
}

document.getElementById('keeper-keep-btn').addEventListener('click', () => keeperChoose(true));
document.getElementById('keeper-skip-btn').addEventListener('click', () => keeperChoose(false));
document.getElementById('keepers-back-btn').addEventListener('click', resetToSearch);

document.addEventListener('keydown', e => {
  if (document.getElementById('screen-keepers').classList.contains('active')) {
    if (e.key === 'ArrowLeft')  keeperChoose(false);
    if (e.key === 'ArrowRight') keeperChoose(true);
  }
});

let keeperTouchX = 0;
document.getElementById('keeper-card').addEventListener('touchstart', e => {
  keeperTouchX = e.touches[0].clientX;
}, { passive: true });
document.getElementById('keeper-card').addEventListener('touchend', e => {
  const dx = e.changedTouches[0].clientX - keeperTouchX;
  if (Math.abs(dx) > 40) keeperChoose(dx > 0);
}, { passive: true });

// ── Compare Screen ─────────────────────────────────────────────────────────

function startRanking(tracks, replayDecisions = []) {
  rankDecisionsBase = replayDecisions;
  totalEstimate     = estimateComparisons(tracks.length);
  sorter            = new InteractiveMergeSort(tracks, replayDecisions);

  saveSession({
    id: currentSessionId, album: pickAlbumFields(currentAlbum), albumArtUrl,
    state: 'ranking', allTracks: allTracks.map(pickTrackFields),
    rankTracks: tracks.map(pickTrackFields), decisions: replayDecisions,
  });

  document.getElementById('compare-album-name').textContent =
    `${currentAlbum.collectionName} · ${currentAlbum.artistName}`;

  show('screen-compare');
  renderNextComparison();
}

function renderNextComparison() {
  requestAnimationFrame(() => {
    if (sorter.isDone()) { showResults(sorter.sorted); return; }
    if (!sorter.current) { setTimeout(renderNextComparison, 10); return; }

    const pct = Math.min(100, Math.round((sorter.comparisonsDone / Math.max(totalEstimate, 1)) * 100));
    document.getElementById('progress-bar').style.width  = pct + '%';
    document.getElementById('progress-text').textContent = `${sorter.comparisonsDone} / ~${totalEstimate} comparisons`;

    populateCard('a', sorter.current.a);
    populateCard('b', sorter.current.b);
    document.getElementById('card-a').className = 'song-card left';
    document.getElementById('card-b').className = 'song-card right';
  });
}

function populateCard(side, track) {
  const art = (track.artworkUrl100 || albumArtUrl || '').replace('100x100bb','600x600bb').replace('100x100','300x300');
  document.getElementById(`bg-${side}`).style.backgroundImage = art ? `url(${art})` : '';
  document.getElementById(`track-num-${side}`).textContent    = track.trackNumber ? `Track ${track.trackNumber}` : '';
  document.getElementById(`title-${side}`).textContent        = track.trackName || track.trackCensoredName || '';
  document.getElementById(`dur-${side}`).textContent          = fmtDuration(track.trackTimeMillis);
}

function choose(side) {
  if (!sorter || sorter.isDone() || !sorter.current) return;

  const winEl  = document.getElementById(side === 'a' ? 'card-a' : 'card-b');
  const loseEl = document.getElementById(side === 'a' ? 'card-b' : 'card-a');
  winEl.classList.add(side === 'a' ? 'choosing-left' : 'choosing-right');
  loseEl.classList.add('losing');

  sorter.choose(side);

  saveSession({
    id: currentSessionId, album: pickAlbumFields(currentAlbum), albumArtUrl,
    state: 'ranking', allTracks: allTracks.map(pickTrackFields),
    rankTracks: sorter.items.map(pickTrackFields),
    decisions: [...rankDecisionsBase, ...sorter.decisions],
  });

  setTimeout(() => {
    if (sorter.isDone()) showResults(sorter.sorted);
    else renderNextComparison();
  }, 320);
}

document.getElementById('card-a').addEventListener('click', () => choose('a'));
document.getElementById('card-b').addEventListener('click', () => choose('b'));

document.addEventListener('keydown', e => {
  if (document.getElementById('screen-compare').classList.contains('active')) {
    if (e.key === 'ArrowLeft')  choose('a');
    if (e.key === 'ArrowRight') choose('b');
  }
});

let touchStartX = 0;
const cardsRow  = document.querySelector('.cards-row');
cardsRow.addEventListener('touchstart', e => { touchStartX = e.touches[0].clientX; }, { passive: true });
cardsRow.addEventListener('touchend',   e => {
  const dx = e.changedTouches[0].clientX - touchStartX;
  if (Math.abs(dx) > 40) choose(dx > 0 ? 'a' : 'b');
}, { passive: true });

// ── Results Screen ─────────────────────────────────────────────────────────

function showResults(ranked) {
  saveSession({
    id: currentSessionId, album: pickAlbumFields(currentAlbum), albumArtUrl,
    state: 'done', allTracks: allTracks.map(pickTrackFields),
    ranked: ranked.map(pickTrackFields),
  });
  renderResults(ranked, true);
}

function renderResults(ranked, showRerank) {
  document.getElementById('results-album-name').textContent =
    `${currentAlbum.collectionName} · ${currentAlbum.artistName}`;
  document.getElementById('rerank-btn').style.display = showRerank ? '' : 'none';

  const list   = document.getElementById('rankings-list');
  list.innerHTML = '';
  const medals = ['🥇', '🥈', '🥉'];
  const art    = currentAlbum.artworkUrl100 || '';

  ranked.forEach((track, i) => {
    const n           = i + 1;
    const medalClass  = n === 1 ? 'gold' : n === 2 ? 'silver' : n === 3 ? 'bronze' : 'plain';
    const rankDisplay = n <= 3 ? medals[i] : `#${n}`;
    const trackArt    = track.artworkUrl100 || art;
    const item        = document.createElement('div');
    item.className    = 'rank-item';
    item.innerHTML    = `
      <div class="rank-num ${medalClass}">${rankDisplay}</div>
      ${trackArt ? `<img class="rank-art" src="${trackArt}" alt="" />` : ''}
      <div class="rank-info">
        <div class="rank-title">${escHtml(track.trackName || track.trackCensoredName || '')}</div>
        <div class="rank-sub">Track ${track.trackNumber || '?'} · ${fmtDuration(track.trackTimeMillis)}</div>
      </div>`;
    list.appendChild(item);
  });

  show('screen-results');
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2200);
}

document.getElementById('share-btn').addEventListener('click', () => {
  const canvas = generateShareCard();
  canvas.toBlob(async blob => {
    const safeName = (currentAlbum.collectionName || 'Rankings').replace(/[/\\?%*:|"<>]/g, '-');
    const file = new File([blob], `${safeName} Rankings.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'My Song Rankings' });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Image saved!');
  }, 'image/png');
});

function truncateText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 0 && ctx.measureText(t + '…').width > maxWidth) t = t.slice(0, -1);
  return t + '…';
}

function generateShareCard() {
  const medals = ['🥇', '🥈', '🥉'];
  const items = Array.from(document.getElementById('rankings-list').querySelectorAll('.rank-item'))
    .map((el, i) => ({ title: el.querySelector('.rank-title').textContent, i }));

  const DPR    = 2;
  const W      = 560;
  const PAD    = 36;
  const ITEM_H = 50;
  const HEAD_H = 136;
  const FOOT_H = 56;
  const H      = HEAD_H + items.length * ITEM_H + FOOT_H;

  const canvas = document.createElement('canvas');
  canvas.width  = W * DPR;
  canvas.height = H * DPR;
  const ctx = canvas.getContext('2d');
  ctx.scale(DPR, DPR);

  ctx.fillStyle = '#0e0d0b';
  ctx.fillRect(0, 0, W, H);

  const grad = ctx.createLinearGradient(PAD, 0, PAD + 64, 0);
  grad.addColorStop(0, '#c4af93');
  grad.addColorStop(1, 'rgba(196,175,147,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(PAD, 24, 64, 2);

  ctx.fillStyle = '#2e2820';
  ctx.font = '600 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('SONG RANKER', W - PAD, 38);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#ede8df';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateText(ctx, currentAlbum.collectionName, W - PAD * 2), PAD, 58);

  ctx.fillStyle = '#8a806e';
  ctx.font = '15px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateText(ctx, currentAlbum.artistName, W - PAD * 2), PAD, 80);

  ctx.fillStyle = '#c4af93';
  ctx.font = '600 11px system-ui, -apple-system, sans-serif';
  ctx.fillText('MY RANKING', PAD, 110);

  ctx.strokeStyle = 'rgba(255,248,230,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD, HEAD_H - 8);
  ctx.lineTo(W - PAD, HEAD_H - 8);
  ctx.stroke();

  items.forEach(({ title, i }) => {
    const y  = HEAD_H + i * ITEM_H;
    const cy = y + ITEM_H / 2;

    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      ctx.fillRect(0, y, W, ITEM_H);
    }

    if (i < 3) {
      ctx.font = '20px serif';
      ctx.fillText(medals[i], PAD, cy + 7);
    } else {
      ctx.fillStyle = '#3a342a';
      ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
      const label = `#${i + 1}`;
      ctx.fillText(label, PAD + (28 - ctx.measureText(label).width) / 2, cy + 5);
    }

    ctx.fillStyle = i < 3 ? '#ede8df' : '#9a8e7c';
    ctx.font = `${i < 3 ? '600' : '400'} 14px system-ui, -apple-system, sans-serif`;
    ctx.fillText(truncateText(ctx, title, W - PAD * 2 - 48), PAD + 48, cy + 5);
  });

  const fy = HEAD_H + items.length * ITEM_H;
  ctx.strokeStyle = 'rgba(255,248,230,0.06)';
  ctx.beginPath();
  ctx.moveTo(PAD, fy + 14);
  ctx.lineTo(W - PAD, fy + 14);
  ctx.stroke();

  ctx.fillStyle = '#2e2820';
  ctx.font = '12px system-ui, -apple-system, sans-serif';
  ctx.fillText('Song Ranker', PAD, fy + 36);

  return canvas;
}

document.getElementById('rerank-btn').addEventListener('click', () => {
  keeperIndex = 0; keptTracks = []; rankDecisionsBase = []; sorter = null;
  showModeScreen(allTracks);
});

// ── Reset ──────────────────────────────────────────────────────────────────

function resetToSearch() {
  sorter            = null;
  currentAlbum      = null;
  albumArtUrl       = '';
  currentSessionId  = null;
  allTracks         = [];
  keeperIndex       = 0;
  keptTracks        = [];
  rankDecisionsBase = [];
  albumGrid.innerHTML      = '';
  searchStatus.textContent = '';
  searchInput.value        = '';
  document.getElementById('recommended-section').style.display = '';
  document.querySelectorAll('.rec-pill').forEach(p => p.classList.remove('loading'));
  showRecents();
  show('screen-search');
}

document.getElementById('restart-btn').addEventListener('click', resetToSearch);
document.getElementById('compare-reset-btn').addEventListener('click', resetToSearch);

// ── Init ───────────────────────────────────────────────────────────────────

loadRecommended();
showRecents();
