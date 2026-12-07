// Twilio "when a message comes in" webhook: https://<bot>/api/whatsapp
import { waitUntil } from "@vercel/functions";
import { config, normalizePhone } from "../lib/config.js";
import { handleAssistantMessage } from "../lib/agent.js";
import { emptyTwiml, recordInbound, sendWhatsApp, verifyTwilioSignature } from "../lib/twilio.js";

export async function POST(request: Request): Promise<Response> {
  const params = new URLSearchParams(await request.text());
  const signature = request.headers.get("x-twilio-signature");
  if (!verifyTwilioSignature(`${config.publicBaseUrl}/api/whatsapp`, params, signature)) {
    return new Response("Invalid signature", { status: 403 });
  }

  const from = normalizePhone(params.get("From") || "");
  const botNumber = params.get("To") ? normalizePhone(params.get("To")!) : "";
  if (botNumber && botNumber !== config.twilioFrom) {
    console.warn(
      `Message arrived on ${botNumber}, but TWILIO_WHATSAPP_FROM is ${config.twilioFrom}. Replies will fail until TWILIO_WHATSAPP_FROM is set to ${botNumber}.`,
    );
  }
  const text = (params.get("Body") || "").trim();
  const hasMedia = Number(params.get("NumMedia") || 0) > 0;

  // Any message opens that person's 24-hour window for free-form messages.
  await recordInbound(from);

  if (from === config.assistantNumber) {
    // Answer Twilio at once and do the work afterwards, so slow model calls never time out the webhook.
    waitUntil(
      (async () => {
        let reply: string;
        try {
          reply = text
            ? await handleAssistantMessage(text)
            : "I can only read text messages for now. Tell me what to remind and when.";
        } catch (error) {
          console.error("Assistant message failed", error);
          reply = "Sorry, something went wrong on my side, and nothing was scheduled. Please try again in a minute.";
        }
        await sendWhatsApp(config.assistantNumber, reply).catch((error) => console.error("Reply failed", error));
      })(),
    );
  } else if (from === config.bossNumber) {
    const forwarded = text || (hasMedia ? "(sent an attachment)" : "(empty message)");
    waitUntil(
      sendWhatsApp(config.assistantNumber, `💬 ${config.bossName} replied to the bot:\n\n${forwarded}`).catch((error) =>
        console.error("Forward failed", error),
      ),
    );
  }
  // Anyone else is ignored.
  return emptyTwiml();
}
