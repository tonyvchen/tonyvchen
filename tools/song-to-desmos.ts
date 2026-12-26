/* The helper behind the Fun page's Song to Desmos popup, a Supabase Edge Function.
   Desmos doesn't accept graphs straight from other websites, so the popup sends its finished
   graph here. This asks Desmos to store it, as Desmos's own "Share a Snapshot" button does,
   and answers with the link. Nothing is kept. */
const SITES = ['https://tonychen.cc', 'https://www.tonychen.cc'];
const BIGGEST = 4_000_000;

Deno.serve(async req => {
  const site = req.headers.get('origin') ?? '';
  if (!SITES.includes(site)) return new Response('Not allowed', { status: 403 });
  const headers = { 'access-control-allow-origin': site, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST', 'content-type': 'application/json', vary: 'origin' };
  const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return answer(405, { error: 'POST only' });
  if (Number(req.headers.get('content-length') ?? 0) > BIGGEST) return answer(413, { error: 'Too big' });

  let state: string, thumbnail: string;
  try {
    const text = await req.text();
    if (text.length > BIGGEST) return answer(413, { error: 'Too big' });
    ({ state, thumbnail } = JSON.parse(text));
    /* Only graphs that look like the popup's own. */
    const graph = JSON.parse(state);
    if (graph.version !== 11 || !graph.expressions.ticker || !graph.expressions.list.some((e: { latex?: string }) => e.latex?.startsWith('\\operatorname{tone}'))) throw 0;
    if (!thumbnail.startsWith('data:image/png;base64,')) throw 0;
  } catch { return answer(400, { error: 'Not a song graph' }); }

  const letters = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const hash = Array.from(crypto.getRandomValues(new Uint8Array(10)), n => letters[n % 36]).join('');
  try {
    const saved = await fetch('https://www.desmos.com/api/v1/calculator-shared/save', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ thumbnailData: thumbnail, hash, type: 'quick-link', state, product: 'graphing', lang: 'en' }),
    });
    if (!saved.ok) throw new Error(`Desmos answered ${saved.status}`);
    return answer(200, { url: `https://www.desmos.com/calculator/${(await saved.json()).hash}` });
  } catch (e) { console.error(e); return answer(502, { error: 'Desmos did not save the graph' }); }
});
