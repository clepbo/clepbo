# WhatsApp Reminder Bot

Sends WhatsApp reminders to the boss. You control it two ways:

- **From claude.ai**, as a custom connector: *"Remind her about the 3pm board call at 2:30."*
- **From WhatsApp**, by texting the bot: *"remind her at 4 to sign the contract"*.

Live at **https://teasoo-whatsapp-bot.vercel.app** (Vercel project `teasoo-whatsapp-bot`).
Times are Lagos time (`Africa/Lagos`) unless `BOT_TIMEZONE` says otherwise.

## How it works

```
claude.ai ──connector──▶ /mcp/<key> ─┐
                                      ├─▶ Postgres (Neon) ─▶ delayed queue ─▶ Meta WhatsApp Cloud API ─▶ WhatsApp
You on WhatsApp ──▶ /api/whatsapp ───┘        ▲
                    (Claude Haiku reads it)    └── sweep every 15 min (safety net)
Meta delivery receipts ──▶ /api/whatsapp  (sent → delivered → read, or failed + alert to you)
```

- The bot talks to Meta's WhatsApp Cloud API directly, with no middleman.
- Each reminder is queued to arrive at its exact time. A sweep every 15 minutes resends anything that was missed.
- When the boss replies to the bot, her reply is forwarded to you.
- If WhatsApp blocks a reminder, the bot tells you why on WhatsApp.
- Only your number (`ASSISTANT_WHATSAPP`) can give the bot commands. Messages from anyone else are ignored.

## Cost

Meta charges no setup or monthly fee. Reminders sent with the approved template are charged as **utility** messages (about $0.0067 each in Nigeria). The bot's replies when you text it are free, because they're answers inside a chat you started. Ten reminders a day comes to about $2 a month.

## Settings (Vercel → Project → Settings → Environment Variables)

| Name | Where to find it |
|---|---|
| `META_ACCESS_TOKEN` | Permanent token from a System User. See step 4 below. Mark as **Sensitive** |
| `META_PHONE_NUMBER_ID` | WhatsApp → API Setup → "Phone number ID". This is an ID, not the phone number |
| `META_APP_SECRET` | App settings → Basic → App secret. Mark as **Sensitive** |
| `META_VERIFY_TOKEN` | Already set. Paste the same value into Meta when you add the webhook |
| `META_REMINDER_TEMPLATE` | Optional. Name of the approved reminder template. See "Reminder template" |
| `META_TEMPLATE_LANGUAGE` | Optional, default `en`. Must match the template's language exactly (e.g. `en`, `en_US`, `en_GB`) |
| `META_GRAPH_VERSION` | Optional, default `v24.0` |
| `BOSS_WHATSAPP` / `BOSS_NAME` | Her number (local 080… numbers work) and how the bot should refer to her |
| `ASSISTANT_WHATSAPP` / `ASSISTANT_NAME` | Your number: the only one that can give commands |
| `MCP_KEY`, `DATABASE_URL`, `BOT_TIMEZONE` | Already set |
| `BOT_MODEL` | Optional, default `anthropic/claude-haiku-5.5`. The model that reads your WhatsApp commands, through Vercel AI Gateway. It needs a card on file there |

Variable changes only take effect after a **redeploy** (Deployments → ⋯ → Redeploy).

## Meta setup (about 30–60 minutes, one time)

1. **Business account.** At business.facebook.com, create a Meta Business account, or use an existing one.
2. **App.** At developers.facebook.com, go to My Apps → Create app → use case **"Connect with customers through WhatsApp"** (type *Business*), and link your business account.
3. **Test first.** Open WhatsApp → **API Setup**. Meta gives you a free test number. Under **To**, add your own WhatsApp number (up to 5 numbers) and confirm it with the code Meta sends. Copy the **Phone number ID** into `META_PHONE_NUMBER_ID`.
4. **Permanent token.** In Business Settings, go to Users → **System users** → Add, with the Admin role. Then **Assign assets**: give it your app (full control) and your WhatsApp account (full control). Then **Generate token** for your app, with the permissions `whatsapp_business_messaging` and `whatsapp_business_management`, set to never expire. Put it in `META_ACCESS_TOKEN`. The 24-hour token on the API Setup page also works for a quick test.
5. **Webhook.** In the app, go to WhatsApp → **Configuration** → Webhook → Edit. Set:
   - Callback URL: `https://teasoo-whatsapp-bot.vercel.app/api/whatsapp`
   - Verify token: the value of `META_VERIFY_TOKEN`

   Then, under **Webhook fields**, subscribe to **messages**.
6. **App secret.** In App settings → Basic → App secret, click **Show** and put it in `META_APP_SECRET`.
7. **Payment.** In WhatsApp Manager → Payment settings, add a card. This is needed before template messages go out.
8. Redeploy, then text the bot.

## Reminder template (to reach the boss at any time)

WhatsApp only allows free-form messages within 24 hours of the boss's last message to the bot. Outside that window, it needs an approved template.

In WhatsApp Manager → **Message templates** → Create:
- **Category:** Utility
- **Name:** `assistant_reminder`
- **Language:** English
- **Body:** `Hello, this is a reminder from your assistant: {{1}}. Reply here if anything changes.`
- **Sample for {{1}}:** `Board meeting with the investors at 3:00 PM today`

Once it's approved (usually within minutes), set `META_REMINDER_TEMPLATE=assistant_reminder` and redeploy. From then on, the bot uses the template automatically whenever her window is closed.

## Going live with your own number

Use a number that is **not** already on WhatsApp, such as a new SIM. In WhatsApp → API Setup → **Add phone number**, verify it by SMS, set a display name like "Office Assistant", and put its Phone number ID in `META_PHONE_NUMBER_ID`. Meta may ask you to verify your business before the display name is approved or before sending limits rise.

## Development

```bash
npm install
npm test            # unit tests
npx tsc --noEmit    # type check
DATABASE_URL=... npx tsx scripts/migrate.ts   # create tables (already done)
```
