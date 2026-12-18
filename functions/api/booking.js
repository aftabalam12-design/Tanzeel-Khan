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

function generateAvailableSlots(dateStr, busySlots) {
  const defaultSlots = [
    '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
    '13:00', '13:30', '14:00', '14:30', '15:00', '15:30',
    '16:00', '16:30'
  ];

  const busySet = new Set();
  for (const busy of busySlots) {
    if (busy.start && busy.start.includes('T')) {
      const startHour = busy.start.split('T')[1].substring(0, 5);
      const endHour = busy.end?.split('T')[1]?.substring(0, 5) || '23:59';
      for (const slot of defaultSlots) {
        if (slot >= startHour && slot < endHour) {
          busySet.add(slot);
        }
      }
    }
  }

  return defaultSlots
    .filter(slot => !busySet.has(slot))
    .map(time => `${dateStr}T${time}:00Z`);
}

export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    const { date, time, name, email, company, message } = body;

    if (!date || !time || !name || !email) {
      return new Response(JSON.stringify({ error: 'Missing required fields' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const startTime = new Date(`${date}T${time}:00Z`);
    const endTime = new Date(startTime.getTime() + 30 * 60 * 1000);

    const formatForGCal = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

    const gcalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE` +
      `&text=${encodeURIComponent('Strategy Call with Tanzeel Khan - Amazon PPC & Walmart Connect Expert')}` +
      `&dates=${formatForGCal(startTime)}/${formatForGCal(endTime)}` +
      `&details=${encodeURIComponent(`Client: ${name}\nEmail: ${email}\nCompany: ${company || 'N/A'}\n\nNotes: ${message || 'No additional notes'}`)}` +
      `&location=${encodeURIComponent('Google Meet (link will be provided)')}` +
      `&add=${encodeURIComponent('tanzeelpk07@gmail.com')}`;

    const accountId = context.env.CF_ACCOUNT_ID || '69f3908b149fc47db8cc0059d9ff09e4';
    const emailToken = context.env.CF_EMAIL_API_TOKEN;

    if (emailToken) {
      const emailResp = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/email/messages`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${emailToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: { address: 'bookings@tanzeelkhan.com', name: 'Tanzeel Khan Bookings' },
          to: [{ address: 'tanzeelpk07@gmail.com', name: 'Tanzeel Khan' }],
          subject: `New Booking: ${name} - ${date} at ${time} UTC`,
          text: `New booking request received:\n\nName: ${name}\nEmail: ${email}\nCompany: ${company || 'N/A'}\nDate: ${date}\nTime: ${time} UTC (30 min)\n\nMessage: ${message || 'No additional notes'}\n\nGoogle Calendar: ${gcalUrl}`,
          html: `<p><strong>New booking request received:</strong></p>
<p>Name: ${name}<br>
Email: ${email}<br>
Company: ${company || 'N/A'}<br>
Date: ${date}<br>
Time: ${time} UTC (30 min)</p>
<p>Message: ${message || 'No additional notes'}</p>
<p><a href="${gcalUrl}">Add to Google Calendar</a></p>`
        })
      });

      if (!emailResp.ok) {
        const err = await emailResp.text();
        console.error('Email sending failed:', err);
      }
    }

    return new Response(JSON.stringify({ success: true, gcalUrl }), {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Booking failed', details: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}