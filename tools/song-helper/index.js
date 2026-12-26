/* The helper behind the Fun page's Song to Desmos popup, a Cloudflare Worker.
   Desmos doesn't accept graphs straight from other websites, so the popup sends its finished
   graph here. This passes it on to Desmos, as Desmos's own "Share a Snapshot" button does,
   and answers with the link. Nothing is kept.
   Cloudflare runs its own copy of this folder, made with the Deploy to Cloudflare link, so a change
   here goes live only once it is made there too. */
const SITES = ['https://tonychen.cc', 'https://www.tonychen.cc'];
const BIGGEST = 5_000_000;

export default {
  async fetch(request) {
    const site = request.headers.get('origin');
    if (!SITES.includes(site)) return new Response('This is the helper for tonychen.cc/fun', { status: 403 });
    const headers = {
      'access-control-allow-origin': site, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST',
      'content-type': 'application/json', vary: 'origin',
    };
    const answer = (status, body) => new Response(JSON.stringify(body), { status, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return answer(405, { error: 'POST only' });
    if (Number(request.headers.get('content-length')) > BIGGEST) return answer(413, { error: 'Too big' });
    /* The graph is passed on unread: the free plan allows only 10 ms of work per request. */
    const graph = await request.arrayBuffer();
    if (graph.byteLength > BIGGEST) return answer(413, { error: 'Too big' });
    try {
      const saved = await fetch('https://www.desmos.com/api/v1/calculator-shared/save', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: graph,
      });
      if (!saved.ok) throw new Error(`Desmos answered ${saved.status}`);
      return answer(200, { url: `https://www.desmos.com/calculator/${(await saved.json()).hash}` });
    } catch (e) {
      console.error(e);
      return answer(502, { error: 'Desmos did not save the graph' });
    }
  },
};
