// Reads the "Deal" boxes (special rates, free mover, discount) from a quote, job or invoice form. Server side.
import { parseDeal, type Deal } from "./pricing";

const val = (form: FormData, key: string) => String(form.get(key) ?? "").trim().slice(0, 80);

/** Returns the deal, or an error message when a number doesn't look right. */
export function readDeal(form: FormData): { deal: Deal; error?: string } {
  const nums = { rate: val(form, "deal_rate"), extra_rate: val(form, "deal_extra_rate"), allin_rate: val(form, "deal_allin_rate"), discount_value: val(form, "deal_value") };
  for (const [k, v] of Object.entries(nums)) {
    if (v && !(Number(v) >= 0 && Number(v) <= 5000)) return { deal: parseDeal({}), error: k === "discount_value" ? "The discount should be a number." : "A special rate should be a number." };
  }
  const deal = parseDeal({
    ...nums,
    label: val(form, "deal_label"),
    free_movers: val(form, "deal_free"),
    discount_kind: val(form, "deal_kind"),
    discount_reason: val(form, "deal_reason"),
  });
  if (deal.discount_kind === "%" && (deal.discount_value ?? 0) > 100) return { deal, error: "A percent discount can't be more than 100%." };
  return { deal };
}

/** Only the parts worth saving (keeps the saved row small and "{}" when there's no deal). */
export function compactDeal(d: Deal): Deal {
  const out: Deal = {};
  if (d.rate) out.rate = d.rate;
  if (d.extra_rate) out.extra_rate = d.extra_rate;
  if (d.allin_rate) out.allin_rate = d.allin_rate;
  if (d.label && (d.rate || d.extra_rate || d.allin_rate)) out.label = d.label;
  if (d.free_movers) out.free_movers = d.free_movers;
  if (d.discount_value) {
    out.discount_kind = d.discount_kind;
    out.discount_value = d.discount_value;
    if (d.discount_reason) out.discount_reason = d.discount_reason;
  }
  if (d.flat_gift) out.flat_gift = d.flat_gift;
  if (d.flat_discount) out.flat_discount = d.flat_discount;
  return out;
}
