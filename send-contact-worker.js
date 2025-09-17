// Cloudflare Worker (module) to receive contact form POST and send email via SendGrid
// Deploy this Worker and set the SENDGRID_API_KEY, CONTACT_EMAIL, EMAIL_FROM as secrets/bindings.

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ ok: false, message: 'Method not allowed' }), { status: 405, headers: { 'Content-Type': 'application/json' } });
    }

    let data;
    try {
      data = await request.json();
    } catch (err) {
      return new Response(JSON.stringify({ ok: false, message: 'Invalid JSON' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }

    const { name, email, company, phone, projectType, timeline, budget, preferredTech, projectDescription, requirements, additionalNotes } = data;
    if (!name || !email || !projectDescription) {
      return new Response(JSON.stringify({ ok: false, message: 'Missing required fields' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }

    const contactEmail = env.CONTACT_EMAIL || 'contact@drstryk.com';
    const from = env.EMAIL_FROM || `Stryk Corp <no-reply@${contactEmail.split('@')[1]}>`;

    function escapeHtml(s){
      if (!s && s !== 0) return '';
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
    }

    const requirementsHtml = Array.isArray(requirements) ? requirements.map(r=>`<li>${escapeHtml(r)}</li>`).join('') : (requirements ? `<li>${escapeHtml(requirements)}</li>` : '');

    const html = `
      <div style="font-family: Arial, Helvetica, sans-serif; color: #0f172a;">
        <h2 style="color:#064e3b">New Project Inquiry — Stryk Corp Website</h2>
        <p><strong>From:</strong> ${escapeHtml(name)} &lt;${escapeHtml(email)}&gt;</p>
        ${company ? `<p><strong>Company:</strong> ${escapeHtml(company)}</p>` : ''}
        ${phone ? `<p><strong>Phone:</strong> ${escapeHtml(phone)}</p>` : ''}
        <hr />
        <h3 style="color:#0b5f2a">Project Summary</h3>
        <p><strong>Type:</strong> ${escapeHtml(projectType || '')}</p>
        <p><strong>Timeline:</strong> ${escapeHtml(timeline || '')}</p>
        <p><strong>Budget:</strong> ${escapeHtml(budget || '')}</p>
        <p><strong>Preferred Tech:</strong> ${escapeHtml(preferredTech || '')}</p>
        <h4>Description</h4>
        <p style="white-space:pre-wrap">${escapeHtml(projectDescription || '')}</p>
        ${requirementsHtml ? `<h4>Requirements</h4><ul>${requirementsHtml}</ul>` : ''}
        ${additionalNotes ? `<h4>Additional Notes</h4><p style="white-space:pre-wrap">${escapeHtml(additionalNotes)}</p>` : ''}
        <hr />
        <p style="font-size:0.9rem;color:#475569">This email was sent from the Stryk Corp portfolio contact form (Cloudflare Worker).</p>
      </div>
    `;

    // Build SendGrid payload
    const sgPayload = {
      personalizations: [ { to: [ { email: contactEmail } ] } ],
      from: { email: from },
      subject: `New project inquiry from ${name}`,
      content: [
        { type: 'text/plain', value: `${name} <${email}> submitted a project inquiry.\n\nDescription:\n${projectDescription}` },
        { type: 'text/html', value: html }
      ]
    };

    const sendgridKey = env.SENDGRID_API_KEY;
    if (!sendgridKey) {
      return new Response(JSON.stringify({ ok: false, message: 'Email provider not configured' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    }

    const sgResp = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${sendgridKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(sgPayload)
    });

    if (!sgResp.ok) {
      const text = await sgResp.text();
      return new Response(JSON.stringify({ ok: false, message: 'Failed to send email', details: text }), { status: 502, headers: { 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({ ok: true, message: 'Your message has been sent. We will respond within 24 hours.' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
};
