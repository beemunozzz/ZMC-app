// Server only: remember a customer's special rates on their customer page (by phone number).
import type { SupabaseClient } from "@supabase/supabase-js";
import { phoneKey } from "./customers";
import { hasSpecialRates, type Deal } from "./pricing";

/** Called after saving a quote or job with "Save these rates on the customer's page" ticked. */
export async function rememberCustomerDeal(supabase: SupabaseClient, phone: string, deal: Deal) {
  const key = phoneKey(phone);
  if (key.length < 7 || !hasSpecialRates(deal)) return;
  const keep = { ...(deal.rate ? { rate: deal.rate } : {}), ...(deal.extra_rate ? { extra_rate: deal.extra_rate } : {}), ...(deal.allin_rate ? { allin_rate: deal.allin_rate } : {}), ...(deal.label ? { label: deal.label } : {}) };
  await supabase.from("customer_notes").upsert({ phone_key: key, deal: keep, updated_at: new Date().toISOString() }, { onConflict: "phone_key" });
}
