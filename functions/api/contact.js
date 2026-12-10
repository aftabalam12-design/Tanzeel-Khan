export async function onRequestPost(context) {
  const data = await context.request.json().catch(() => null);
  if (!data || !data.name || !/^\S+@\S+\.\S+$/.test(data.email || '')) {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid input' }), {
      status: 400,
      headers: { 'content-type': 'application/json' },
    });
  }
  // Forward to email via a free service, or store in KV. Here we just acknowledge.
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}
