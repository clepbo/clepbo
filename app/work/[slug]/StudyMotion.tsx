"use client";

import { Cursor, useReveal } from "@/app/motion";

/** The case page's share of the site's motion: the cursor, and sections that rise in. */
export default function StudyMotion() {
  useReveal([]);
  return <Cursor />;
}
