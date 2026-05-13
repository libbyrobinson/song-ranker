const ITUNES_BASE = 'https://yellow-sea-2a1d.libbygrobinson.workers.dev';

async function searchAlbums(query) {
  const url = `${ITUNES_BASE}/search?term=${encodeURIComponent(query)}&entity=album&media=music&limit=24&country=US`;
  const res  = await fetch(url);
  const data = await res.json();
  const seen = new Set();
  return data.results.filter(a => {
    if (seen.has(a.collectionId)) return false;
    seen.add(a.collectionId);
    return true;
  });
}

async function getAlbumTracks(collectionId) {
  const url  = `${ITUNES_BASE}/lookup?id=${collectionId}&entity=song&country=US`;
  const res  = await fetch(url);
  const data = await res.json();
  return data.results
    .filter(r => r.wrapperType === 'track' && r.kind === 'song')
    .sort((a, b) => (a.discNumber - b.discNumber) || (a.trackNumber - b.trackNumber));
}
