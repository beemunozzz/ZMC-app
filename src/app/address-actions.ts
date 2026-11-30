"use server";

import { requireMember } from "@/lib/crew";
import { suggestAddresses } from "@/lib/google";

/** Address suggestions while typing (anyone signed in: Zach on quotes and jobs, crew for their home address). */
export async function suggest(input: string, session: string): Promise<string[]> {
  const { me } = await requireMember();
  if (!me) return [];
  return suggestAddresses(String(input ?? ""), String(session ?? ""));
}
