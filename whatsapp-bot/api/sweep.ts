// Private scheduled safety net (see "schedules" in vercel.json).
import { handleSchedule } from "@vercel/schedules";
import { sweep } from "../lib/reminders.js";

export const POST = handleSchedule(async () => {
  const result = await sweep();
  console.log("sweep", result);
});
