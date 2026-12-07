// Receives each reminder from the queue at its send time.
import { handleCallback } from "@vercel/queue";
import { dispatch } from "../../lib/reminders.js";

export const POST = handleCallback(
  async (message: { id: string }) => {
    await dispatch(message.id);
  },
  {
    retry: (_error, metadata) => ({ afterSeconds: Math.min(300, 2 ** metadata.deliveryCount * 10) }),
  },
);
