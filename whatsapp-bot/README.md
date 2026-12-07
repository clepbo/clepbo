# WhatsApp Reminder Bot

Sends WhatsApp reminders to the boss. You control it two ways:

- **From claude.ai**, as a custom connector: *"Remind her about the 3pm board call at 2:30."*
- **From WhatsApp**, by texting the bot: *"remind her at 4 to sign the Dangote contract"*.

Live at **https://teasoo-whatsapp-bot.vercel.app** (Vercel project `teasoo-whatsapp-bot`).
Times are Lagos time (`Africa/Lagos`) unless `BOT_TIMEZONE` says otherwise.

## How it works

```
claude.ai ──connector──▶ /mcp/<key> ─┐
                                      ├─▶ Postgres (Neon) ─▶ delayed queue ─▶ Twilio ─▶ WhatsApp
You on WhatsApp ──▶ /api/whatsapp ───┘        ▲
                    (Claude Haiku reads it)    └── sweep every 15 min (safety net)
Twilio delivery receipts ──▶ /api/twilio-status  (sent → delivered → read, or failed + alert to you)
```

- Each reminder is queued to arrive at its exact time. A sweep every 15 minutes resends anything that was missed.
- When the boss replies to the bot, her reply is forwarded to you.
- If WhatsApp blocks a reminder, the bot tells you why on WhatsApp.
- Only your number (`ASSISTANT_WHATSAPP`) can give the bot commands. Messages from anyone else are ignored.

## Settings (Vercel → Project → Settings → Environment Variables)

| Name | Example | Notes |
|---|---|---|
| `TWILIO_ACCOUNT_SID` | `AC…` | Twilio Console home page |
| `TWILIO_AUTH_TOKEN` | | Twilio Console home page. Mark as **Sensitive** |
| `TWILIO_WHATSAPP_FROM` | `+14155238886` | Sandbox number now. Your own WhatsApp sender later |
| `BOSS_WHATSAPP` | `+234…` | International format |
| `BOSS_NAME` | `Mrs Ade` | How the bot refers to her |
| `ASSISTANT_WHATSAPP` | `+234…` | Your number: the only one that can give commands |
| `ASSISTANT_NAME` | `Israel` | |
| `MCP_KEY` | (already set) | Secret part of the connector URL |
| `PUBLIC_BASE_URL` | `https://teasoo-whatsapp-bot.vercel.app` | Already set |
| `DATABASE_URL` | (already set) | Neon project "WhatsApp Reminder Bot" |
| `TWILIO_REMINDER_TEMPLATE_SID` | `HX…` | Optional. See "Going live" |
| `BOT_TIMEZONE` | `Africa/Lagos` | Already set |
| `BOT_MODEL` | `anthropic/claude-haiku-5.5` | Optional. The model that reads your WhatsApp commands, through Vercel AI Gateway |

Variable changes only take effect after a **redeploy** (Deployments → ⋯ → Redeploy).

## Twilio sandbox (testing)

1. Twilio Console → Messaging → Try it out → **Send a WhatsApp message**. From every phone that should receive messages, send the join code to +1 415 523 8886. Sandbox joins expire after 72 hours.
2. Sandbox settings → **When a message comes in**: `https://teasoo-whatsapp-bot.vercel.app/api/whatsapp`, method **POST**.

## Connect claude.ai

claude.ai → Settings → Connectors → **Add custom connector** → URL `https://teasoo-whatsapp-bot.vercel.app/mcp/<MCP_KEY>`.
Anyone who has this URL can send messages as the bot, so keep it private. To revoke it, change `MCP_KEY` and redeploy.

Tools: `get_bot_status`, `schedule_reminder`, `send_whatsapp_message`, `list_reminders`, `update_reminder`, `cancel_reminder`.

## Going live (after testing)

1. **Your own number.** Twilio → Messaging → Senders → WhatsApp senders. Register a number that isn't already on WhatsApp, with a display name like "Office Assistant". Put it in `TWILIO_WHATSAPP_FROM`, and set that sender's webhook to `/api/whatsapp`.
2. **Reminder template.** WhatsApp only allows free-form messages within 24 hours of the boss's last message to the bot. To reach her at any time, Twilio → Content Template Builder → new template, category **Utility**, body `🔔 Reminder: {{1}}`. Submit it for WhatsApp approval, then put its `HX…` SID in `TWILIO_REMINDER_TEMPLATE_SID`. Once that's set, the bot uses the template automatically whenever the window is closed.

## Development

```bash
npm install
npm test            # unit tests
npx tsc --noEmit    # type check
DATABASE_URL=... npx tsx scripts/migrate.ts   # create tables (already done)
```
