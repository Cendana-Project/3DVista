// /media/*  (tour tiles, hotspot images, audio)
//
// Cloudflare Pages allows at most 20,000 files per deployment, and the tour has ~62,000 files
// under media/. They live in R2 (binding MEDIA_BUCKET, key media/<path>) and this Function
// serves them, so the Pages build can strip public/Vista/media (see docs/team-showcase.md).
//
// Falls back to the static file when R2 has no such object or the binding is missing, so a
// Pages project that still ships media/ keeps working instead of answering 500 on every tile.
function safeDecode(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export async function onRequestGet(context) {
  const { env, params, request } = context;
  const segments = Array.isArray(params.path) ? params.path : [params.path];
  const key = `media/${segments.map(safeDecode).join('/')}`;

  if (env.MEDIA_BUCKET) {
    try {
      const object = await env.MEDIA_BUCKET.get(key);
      if (object) {
        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set('etag', object.httpEtag);
        headers.set('Cache-Control', 'public, max-age=604800');
        return new Response(object.body, { headers });
      }
    } catch (err) {
      // R2 hiccup: try the static copy below rather than failing the tile.
    }
  }

  const res = await env.ASSETS.fetch(request);
  // For unknown paths Pages answers with the main page (200 text/html). A tile must never be
  // HTML, so report a proper 404 instead.
  if ((res.headers.get('content-type') || '').includes('text/html')) {
    return new Response('Not found', { status: 404 });
  }
  return res;
}
