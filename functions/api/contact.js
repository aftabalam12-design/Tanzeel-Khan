export async function onRequestPost(context) {
  const data = await context.request.json().catch(() => null);
  if (!data || !data.name || !/^\S+@\S+\.\S+$/.test(data.email || '')) {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid input' }), {
      status: 400,
      headers: { 'content-type': 'application/json' },
    });
  }

  const accountId = context.env.CF_ACCOUNT_ID || '69f3908b149fc47db8cc0059d9ff09e4';
  const apiToken = context.env.CF_EMAIL_API_TOKEN;
  if (!apiToken) {
    return new Response(JSON.stringify({ ok: false, error: 'Email service not configured' }), {
      status: 500,
      headers: { 'content-type': 'application/json' },
    });
  }

  const textBody = [
    'Name: ' + data.name,
    'Email: ' + data.email,
    'Marketplace: ' + (data.marketplace || ''),
    'Monthly spend: ' + (data.spend || ''),
    'Website: ' + (data.website || ''),
    '',
    'Goals:',
    data.goals || '',
  ].join('\n');

  const res = await fetch('https://api.cloudflare.com/client/v4/accounts/' + accountId + '/email/sending/send', {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + apiToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: { address: 'contact@tanzeelkhan.com', name: 'Tanzeel Khan Website' },
      to: [{ address: 'tanzeelpk07@gmail.com', name: 'Tanzeel Khan' }],
      subject: 'New contact form submission from ' + data.name,
      text: textBody,
      html: '<pre>' + textBody.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</pre>',
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    return new Response(JSON.stringify({ ok: false, error: 'Email send failed', detail: err }), {
      status: 502,
      headers: { 'content-type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}
