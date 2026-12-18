// Cloudflare Pages Function: /api/booking
// Google Calendar integration & booking notifications for tanzeelpk07@gmail.com

export async function onRequestGet(context) {
  const apiKey = context.env.GOOGLE_CALENDAR_API_KEY || 'AIzaSyCWiYhwHIfRdFkeOadnLQyT7XNPtdmcdYA';
  const calendarId = encodeURIComponent('tanzeelpk07@gmail.com');
  const url = new URL(context.request.url);
  const dateStr = url.searchParams.get('date');

  const defaultSlots = [
    '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
    '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30'
  ];

  if (!dateStr) {
    return new Response(JSON.stringify({ ok: true, defaultSlots, busyTimes: [] }), {
      status: 200,
      headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
    });
  }

  try {
    const timeMin = new Date(`${dateStr}T00:00:00Z`).toISOString();
    const timeMax = new Date(`${dateStr}T23:59:59Z`).toISOString();

    const gRes = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events?key=${apiKey}&timeMin=${timeMin}&timeMax=${timeMax}&singleEvents=true`,
      { headers: { Accept: 'application/json' } }
    );

    let busyTimes = [];
    if (gRes.ok) {
      const gData = await gRes.json();
      if (gData.items && Array.isArray(gData.items)) {
        busyTimes = gData.items.map(item => ({
          start: item.start?.dateTime || item.start?.date,
          end: item.end?.dateTime || item.end?.date,
        }));
      }
    }

    return new Response(JSON.stringify({ ok: true, date: dateStr, defaultSlots, busyTimes }), {
      status: 200,
      headers: { 
        'content-type': 'application/json',
        'cache-control': 'public, max-age=60',
        'access-control-allow-origin': '*'
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ ok: true, date: dateStr, defaultSlots, busyTimes: [] }), {
      status: 200,
      headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
    });
  }
}

export async function onRequestPost(context) {
  const data = await context.request.json().catch(() => null);

  if (!data || !data.name || !/^\S+@\S+\.\S+$/.test(data.email || '') || !data.date || !data.time) {
    return new Response(JSON.stringify({ ok: false, error: 'Name, valid email, date, and time slot are required.' }), {
      status: 400,
      headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
    });
  }

  const [year, month, day] = data.date.split('-');
  const [hours, minutes] = data.time.split(':');
  
  const startDate = new Date(Date.UTC(year, month - 1, day, hours, minutes));
  const endDate = new Date(startDate.getTime() + 30 * 60 * 1000);

  const formatGCalDate = (d) => d.toISOString().replace(/-|:|\.\d\d\d/g, '');
  
  const title = encodeURIComponent(`Amazon/Walmart PPC Strategy Call: Tanzeel Khan & ${data.name}`);
  const details = encodeURIComponent(
    `Client Name: ${data.name}\nClient Email: ${data.email}\nPhone: ${data.phone || 'N/A'}\nMarketplace: ${data.marketplace || 'N/A'}\nGoals/Notes: ${data.notes || 'N/A'}\n\nOrganizer: Tanzeel Khan (tanzeelpk07@gmail.com)`
  );
  const dates = `${formatGCalDate(startDate)}/${formatGCalDate(endDate)}`;
  
  const gcalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${dates}&details=${details}&add=${encodeURIComponent(data.email)}&add=tanzeelpk07%40gmail.com`;

  const accountId = context.env.CF_ACCOUNT_ID || '69f3908b149fc47db8cc0059d9ff09e4';
  const apiToken = context.env.CF_EMAIL_API_TOKEN;

  let emailSent = false;
  if (apiToken) {
    const textBody = [
      '📅 NEW MEETING SCHEDULED!',
      '----------------------------------------',
      'Client Name: ' + data.name,
      'Client Email: ' + data.email,
      'Phone: ' + (data.phone || 'Not provided'),
      'Marketplace: ' + (data.marketplace || 'Not specified'),
      'Date & Time: ' + data.date + ' at ' + data.time + ' UTC (30 mins)',
      'Goals / Notes: ' + (data.notes || 'None'),
      '----------------------------------------',
      'Add to Google Calendar:',
      gcalUrl,
    ].join('\n');

    try {
      const emailRes = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/email/sending/send`, {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + apiToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: { address: 'contact@tanzeelkhan.com', name: 'Tanzeel Khan Calendar' },
          to: [{ address: 'tanzeelpk07@gmail.com', name: 'Tanzeel Khan' }],
          subject: `📅 Strategy Call Booked: ${data.name} (${data.date} @ ${data.time} UTC)`,
          text: textBody,
          html: `<div style="font-family:sans-serif;line-height:1.6;color:#111;max-width:600px;margin:0 auto;padding:20px;border:1px solid #e1e8ed;border-radius:8px">
            <h2 style="color:#0e3b43;margin-top:0">📅 New Strategy Call Booked!</h2>
            <p><strong>Client Name:</strong> ${data.name}</p>
            <p><strong>Client Email:</strong> <a href="mailto:${data.email}">${data.email}</a></p>
            <p><strong>Phone:</strong> ${data.phone || 'N/A'}</p>
            <p><strong>Marketplace:</strong> ${data.marketplace || 'N/A'}</p>
            <p><strong>Date & Time:</strong> <code>${data.date} at ${data.time} UTC</code> (30 Mins)</p>
            <p><strong>Goals & Notes:</strong> ${data.notes || 'None'}</p>
            <hr style="border:none;border-top:1px solid #ddd;margin:20px 0" />
            <a href="${gcalUrl}" target="_blank" style="display:inline-block;padding:12px 24px;background:#4285f4;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold">📅 Add to Google Calendar</a>
          </div>`,
        }),
      });
      emailSent = emailRes.ok;
    } catch (e) {
      console.error('Email notification error:', e);
    }
  }

  return new Response(
    JSON.stringify({
      ok: true,
      message: 'Appointment scheduled successfully!',
      gcalUrl: gcalUrl,
      emailSent: emailSent,
      details: {
        name: data.name,
        email: data.email,
        date: data.date,
        time: data.time,
      },
    }),
    {
      status: 200,
      headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
    }
  );
}
