"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/crew";
import { phoneKey } from "@/lib/customers";
import { readDeal } from "@/lib/deal-form";
import { hasSpecialRates, parseDeal, type Deal } from "@/lib/pricing";

/** Zach's private note about a customer (by the customer's key). */
export async function saveCustomerNote(form: FormData) {
  const { supabase, me } = await requireMember();
  if (me?.role !== "owner") return;
  const key = String(form.get("key") ?? "").slice(0, 120);
  if (!/^(\d{7,10}|n-[a-z0-9-]+)$/.test(key)) return;
  const note = String(form.get("note") ?? "").slice(0, 4000);
  await supabase.from("customer_notes").upsert({ phone_key: key, note, updated_at: new Date().toISOString() }, { onConflict: "phone_key" });
  revalidatePath(`/customers/${key}`);
}

/** A customer's saved special rates (by phone number), for the quote and job forms. Owner only. */
export async function findCustomerDeal(phone: string): Promise<Deal | null> {
  const { supabase, me } = await requireMember();
  if (me?.role !== "owner") return null;
  const key = phoneKey(phone);
  if (key.length < 7) return null;
  const { data } = await supabase.from("customer_notes").select("deal").eq("phone_key", key).maybeSingle();
  const d = parseDeal(data?.deal);
  return hasSpecialRates(d) ? { rate: d.rate, extra_rate: d.extra_rate, allin_rate: d.allin_rate, label: d.label } : null;
}

/** Save (or clear) a customer's special rates from their customer page. */
export async function saveCustomerDeal(form: FormData) {
  const { supabase, me } = await requireMember();
  if (me?.role !== "owner") return;
  const key = String(form.get("key") ?? "").slice(0, 120);
  if (!/^(\d{7,10}|n-[a-z0-9-]+)$/.test(key)) return;
  const clear = form.get("clear") === "1";
  const { deal } = readDeal(form);
  const keep = clear ? {} : { ...(deal.rate ? { rate: deal.rate } : {}), ...(deal.extra_rate ? { extra_rate: deal.extra_rate } : {}), ...(deal.allin_rate ? { allin_rate: deal.allin_rate } : {}), ...(deal.label ? { label: deal.label } : {}) };
  await supabase.from("customer_notes").upsert({ phone_key: key, deal: keep, updated_at: new Date().toISOString() }, { onConflict: "phone_key" });
  revalidatePath(`/customers/${key}`);
}

