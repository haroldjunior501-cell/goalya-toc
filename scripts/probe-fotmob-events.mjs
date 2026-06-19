const H = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120' };

async function main() {
  const fixtures = await fetch(
    'https://www.fotmob.com/api/data/leagues?id=77&tab=fixtures&season=2026',
    { headers: H }
  ).then((r) => r.json());

  const all = fixtures?.fixtures?.allMatches ?? [];
  let id = all.find((m) => m.status?.started && !m.status?.finished)?.id;
  if (!id) id = all.find((m) => m.status?.finished)?.id ?? all[0]?.id;
  console.log('matchId', id, 'fixtures', all.length);

  if (!id) return;

  const md = await fetch(`https://www.fotmob.com/api/matchDetails?matchId=${id}`, { headers: H }).then((r) =>
    r.json()
  );
  console.log('top keys', Object.keys(md));

  const candidates = [
    ['header.events', md?.header?.events],
    ['content.matchFacts.events', md?.content?.matchFacts?.events],
    ['events', md?.events],
    ['header.status', md?.header?.status],
    ['content', md?.content ? Object.keys(md.content) : null],
  ];
  for (const [label, val] of candidates) {
    console.log('\n---', label, '---');
    console.log(JSON.stringify(val, null, 2)?.slice(0, 2000));
  }
}

main().catch(console.error);
