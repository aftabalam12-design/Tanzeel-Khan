export async function onRequestGet(context) {
  const apiKey = context.env.GOOGLE_CALENDAR_API_KEY || 'AIzaSyCWiYhwHIfRdFkeOadnLQyT7XNPtdmcdYA';
  const calendarId = encodeURIComponent('tanzeelpk07@gmail.com');
  const url = new URL(context.request.url);
  const dateStr = url.searchParams.get('date');

  if (!dateStr) {
    return new Response(JSON.stringify({ error: 'date parameter required (YYYY-MM-DD)' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const startOfDay = `${dateStr}T00:00:00Z`;
  const endOfDay = `${dateStr}T23:59:59Z`;

  const gcalUrl = `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events?key=${apiKey}&timeMin=${startOfDay}&timeMax=${endOfDay}&singleEvents=true&orderBy=startTime`;

  try {
    const resp = await fetch(gcalUrl);
    let busySlots = [];

    if (resp.ok) {
      const data = await resp.json();
      busySlots = (data.items || [])
        .filter(e => e.status !== 'cancelled')
        .map(e => ({
          start: e.start?.dateTime || e.start?.date,
          end: e.end?.dateTime || e.end?.date
        }));
    } else if (resp.status === 401 || resp.status === 404) {
      // Calendar not publicly accessible - fall back to all slots available
      console.warn(`Calendar not accessible via API key (status: ${resp.status}). Falling back to all slots available.`);
    } else {
      const err = await resp.text();
      return new Response(JSON.stringify({ error: 'Google Calendar API error', details: err }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const availableSlots = generateAvailableSlots(dateStr, busySlots);
    return new Response(JSON.stringify({ date: dateStr, availableSlots, busySlots }), {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Failed to fetch calendar', details: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

export async function onRequestPost(context) {
  const data = await context.request.json().catch(() => null);
  if (!data) {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const { date, time, name, email, company, goals, marketplace, spend } = data;
  if (!date || !time || !name || !email) {
    return new Response(JSON.stringify({ error: 'Missing required fields: date, time, name, email' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // time may be an ISO timestamp (e.g. "2026-12-18T09:00:00Z") or HH:MM string
  let start;
  if (time.includes('T')) {
    start = new Date(time);
  } else {
    const [hours, minutes] = time.split(':').map(Number);
    start = new Date(`${date}T${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}:00Z`);
  }
  const end = new Date(start.getTime() + 30 * 60 * 1000);
  const startStr = start.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const endStr = end.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const calendarLink = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('Strategy Call with Tanzeel Khan')}&dates=${startStr}/${endStr}&details=${encodeURIComponent(
    `Amazon PPC & Walmart Connect Strategy Call\n\nName: ${name}\nEmail: ${email}\nCompany: ${company || 'N/A'}\nMarketplace: ${marketplace || 'N/A'}\nMonthly Ad Spend: ${spend || 'N/A'}\n\nGoals & Challenges:\n${goals || 'N/A'}`
  )}&add=${encodeURIComponent('tanzeelpk07@gmail.com')}`;

  try {
    const emailToken = context.env.CF_EMAIL_API_TOKEN;
    const accountId = context.env.CF_ACCOUNT_ID;

    if (emailToken && accountId) {
      await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/email/sending/send`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${emailToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: { address: 'noreply@tanzeelkhan.com', name: 'Tanzeel Khan Booking' },
          to: [{ address: 'tanzeelpk07@gmail.com' }],
          subject: `New Strategy Call Booking: ${name} - ${date} at ${time} UTC`,
          html: `
            <h2>New Strategy Call Booking</h2>
            <p><strong>Name:</strong> ${name}</p>
            <p><strong>Email:</strong> ${email}</p>
            <p><strong>Company:</strong> ${company || 'N/A'}</p>
            <p><strong>Marketplace:</strong> ${marketplace || 'N/A'}</p>
            <p><strong>Monthly Ad Spend:</strong> ${spend || 'N/A'}</p>
            <p><strong>Date:</strong> ${date}</p>
            <p><strong>Time:</strong> ${time} UTC (30 min)</p>
            <p><strong>Goals & Challenges:</strong></p>
            <p>${(goals || 'N/A').replace(/\n/g, '<br>')}</p>
            <hr>
            <p><a href="${calendarLink}">Add to Google Calendar</a></p>
          `
        })
      });
    }
  } catch (err) {
    console.error('Email send failed:', err);
  }

  return new Response(JSON.stringify({ success: true, calendarLink }), {
    headers: { 'Content-Type': 'application/json' }
  });
}

function generateAvailableSlots(dateStr, busySlots) {
  const slots = [];
  const dayStart = 9;
  const dayEnd = 17;

  for (let h = dayStart; h < dayEnd; h++) {
    for (let m of [0, 30]) {
      const slotStart = new Date(`${dateStr}T${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:00Z`);
      const slotEnd = new Date(slotStart.getTime() + 30 * 60 * 1000);

      const isBusy = busySlots.some(b => {
        const bStart = new Date(b.start);
        const bEnd = new Date(b.end);
        return slotStart < bEnd && slotEnd > bStart;
      });

      if (!isBusy) {
        slots.push(slotStart.toISOString());
      }
    }
  }
  return slots;
}