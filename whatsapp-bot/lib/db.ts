import { neon } from "@neondatabase/serverless";
import { config } from "./config.js";

let client: ReturnType<typeof neon> | undefined;

export function sql() {
  client ??= neon(config.databaseUrl);
  return client;
}

export type ReminderStatus = "pending" | "sending" | "sent" | "delivered" | "read" | "failed" | "cancelled";

export interface Reminder {
  id: string;
  recipient: string;
  recipient_label: string;
  message: string;
  send_at: Date;
  status: ReminderStatus;
  created_via: string;
  created_at: Date;
  enqueued_at: Date | null;
  sent_at: Date | null;
  wa_message_id: string | null;
  error: string | null;
}

/** Idempotent schema setup; run once with `npm run migrate` or via the Neon console. */
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS reminders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient text NOT NULL,
    recipient_label text NOT NULL,
    message text NOT NULL,
    send_at timestamptz NOT NULL,
    status text NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending','sending','sent','delivered','read','failed','cancelled')),
    created_via text NOT NULL DEFAULT 'claude',
    created_at timestamptz NOT NULL DEFAULT now(),
    enqueued_at timestamptz,
    sent_at timestamptz,
    wa_message_id text,
    error text
  )`,
  // Upgrade from the Twilio version of the bot.
  `DO $$ BEGIN
     IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reminders' AND column_name = 'twilio_sid') THEN
       ALTER TABLE reminders RENAME COLUMN twilio_sid TO wa_message_id;
     END IF;
   END $$`,
  `DROP INDEX IF EXISTS reminders_sid_idx`,
  `CREATE INDEX IF NOT EXISTS reminders_due_idx ON reminders (send_at) WHERE status IN ('pending','sending')`,
  `CREATE INDEX IF NOT EXISTS reminders_msg_idx ON reminders (wa_message_id)`,
  `CREATE TABLE IF NOT EXISTS contacts_seen (
    phone text PRIMARY KEY,
    last_inbound_at timestamptz NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS inbound_seen (
    id text PRIMARY KEY,
    at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS chat_log (
    id bigserial PRIMARY KEY,
    role text NOT NULL CHECK (role IN ('user','assistant')),
    content text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
];
