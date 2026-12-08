// Public privacy policy page, required by Meta to publish the app.
const PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Privacy Policy – Reminder Assistant</title>
<style>
  body { font: 16px/1.6 system-ui, -apple-system, Segoe UI, Roboto, sans-serif; max-width: 42rem; margin: 3rem auto; padding: 0 1.25rem; color: #1f2328; }
  h1 { font-size: 1.6rem; margin-bottom: .25rem; }
  h2 { font-size: 1.1rem; margin-top: 2rem; }
  .muted { color: #59636e; }
</style>
</head>
<body>
<h1>Privacy Policy</h1>
<p class="muted">Reminder Assistant · Last updated 8 December 2026</p>

<p>Reminder Assistant is a private WhatsApp tool used by a personal assistant to send scheduled reminders to the person they work for. It is not a public service and does not accept messages from the general public.</p>

<h2>What we collect</h2>
<ul>
  <li>The WhatsApp phone numbers of the assistant and the person receiving reminders.</li>
  <li>The text of reminders, their scheduled times and their delivery status (sent, delivered, read or failed).</li>
  <li>Messages sent to the bot by the assistant or the reminder recipient, so the bot can act on them or pass them on.</li>
</ul>
<p>Messages from any other number are ignored and not stored, apart from a message identifier kept for up to 7 days to prevent duplicate processing.</p>

<h2>How it is used</h2>
<p>Only to schedule, send and track reminders, and to forward replies between the recipient and the assistant. Messages from the assistant are processed by an AI model to understand the request. We do not sell, share or use this information for advertising.</p>

<h2>Where it is stored</h2>
<p>Reminders are stored in a private database hosted by Neon, and the service runs on Vercel. Messages are delivered through Meta's WhatsApp Business Platform, subject to <a href="https://www.whatsapp.com/legal/business-policy">WhatsApp's policies</a>.</p>

<h2>Retention and deletion</h2>
<p>Conversation history used to understand requests is kept for up to 7 days. Reminder records are kept until deleted. To have your information deleted, ask the assistant who set up the reminders (for example by replying in the same WhatsApp chat), and it will be removed within 30 days.</p>

<h2>Contact</h2>
<p>Questions about this policy can be sent to the assistant operating this service through the same WhatsApp chat.</p>
</body>
</html>`;

export function GET(): Response {
  return new Response(PAGE, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
