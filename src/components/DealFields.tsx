"use client";

import { useState } from "react";
import { hasSpecialRates, money, type Deal, type Prices } from "@/lib/pricing";

const input =
  "h-11 w-full min-w-0 rounded-xl border border-line bg-bg px-3 text-base text-ink outline-none focus:border-primary";
const label = "flex min-w-0 flex-col gap-1 text-xs font-medium text-muted";

const s = (n: number | null | undefined) => (n ? String(n) : "");

/**
 * The "Deal" boxes on a quote, job or invoice: special rates (returning customers), free movers and a discount.
 * Controlled: the parent keeps the deal (so the price updates live). Writes hidden-safe named inputs for the server.
 */
export function DealFields({
  deal,
  onChange,
  prices,
  movers,
  saved,
  showSaveForCustomer,
}: {
  deal: Deal;
  onChange: (d: Deal) => void;
  prices: Prices;
  movers: number;
  /** The customer's saved special rates (from their customer page), if any. */
  saved?: Deal | null;
  /** Offer "Save these rates for this customer" (quotes and jobs with a phone number). */
  showSaveForCustomer?: boolean;
}) {
  const [openRates, setOpenRates] = useState(hasSpecialRates(deal));
  const set = (k: keyof Deal) => (e: React.ChangeEvent<HTMLInputElement>) =>
    onChange({ ...deal, [k]: k === "label" || k === "discount_reason" ? e.target.value : e.target.value === "" ? null : Number(e.target.value) });
  const free = deal.free_movers ?? 0;
  const maxFree = Math.max(0, movers - 1);
  const savedDiffers =
    saved && hasSpecialRates(saved) && (saved.rate !== deal.rate || saved.extra_rate !== deal.extra_rate || saved.allin_rate !== deal.allin_rate);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-bg/60 p-3">
      {/* Special rates */}
      <input type="hidden" name="deal_rate" value={openRates ? s(deal.rate) : ""} />
      <input type="hidden" name="deal_extra_rate" value={openRates ? s(deal.extra_rate) : ""} />
      <input type="hidden" name="deal_allin_rate" value={openRates ? s(deal.allin_rate) : ""} />
      <input type="hidden" name="deal_label" value={openRates ? (deal.label ?? "") : ""} />
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-ink">Special rates</span>
          <button
            type="button"
            role="switch"
            aria-checked={openRates}
            onClick={() => {
              const on = !openRates;
              setOpenRates(on);
              if (on && !hasSpecialRates(deal) && saved && hasSpecialRates(saved))
                onChange({ ...deal, rate: saved.rate, extra_rate: saved.extra_rate, allin_rate: saved.allin_rate, label: saved.label });
              if (!on) onChange({ ...deal, rate: null, extra_rate: null, allin_rate: null, label: "" });
            }}
            className={`press relative h-7 w-12 shrink-0 rounded-full transition-colors ${openRates ? "bg-primary" : "bg-line"}`}
          >
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${openRates ? "translate-x-[22px]" : "translate-x-0.5"}`} />
            <span className="sr-only">Special rates</span>
          </button>
        </div>
        {!openRates && (
          <p className="text-xs text-muted">
            For returning customers who keep their old rates.
            {saved && hasSpecialRates(saved) && <span className="font-semibold text-primary"> This customer has saved rates: turn this on to use them.</span>}
          </p>
        )}
        {openRates && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <label className={label}>
                Per mover /hr
                <input type="number" inputMode="decimal" min={0} step={5} value={s(deal.rate)} onChange={set("rate")} placeholder={String(prices.rate)} className={input} />
              </label>
              <label className={label}>
                Each mover past {prices.allin_movers}
                <input type="number" inputMode="decimal" min={0} step={5} value={s(deal.extra_rate)} onChange={set("extra_rate")} placeholder={String(deal.rate || prices.rate)} className={input} />
              </label>
              <label className={label}>
                Our truck + {prices.allin_movers} /hr
                <input type="number" inputMode="decimal" min={0} step={5} value={s(deal.allin_rate)} onChange={set("allin_rate")} placeholder={String(prices.allin_rate)} className={input} />
              </label>
            </div>
            <label className={label}>
              Why (only you see this)
              <input value={deal.label ?? ""} onChange={set("label")} maxLength={80} placeholder="e.g. Returning customer, 2024 rates" className={input} />
            </label>
            <p className="text-xs text-muted">Blank boxes use the normal price ({money(prices.rate)} per mover, {money(prices.allin_rate)} with our truck).</p>
            {savedDiffers && (
              <button
                type="button"
                onClick={() => onChange({ ...deal, rate: saved!.rate, extra_rate: saved!.extra_rate, allin_rate: saved!.allin_rate, label: saved!.label })}
                className="self-start text-sm font-semibold text-primary"
              >
                Use this customer&apos;s saved rates
              </button>
            )}
            {showSaveForCustomer && (
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" name="deal_save_customer" value="1" defaultChecked={!saved || !hasSpecialRates(saved)} className="h-5 w-5 accent-[var(--color-primary)]" />
                Save these rates on the customer&apos;s page for next time
              </label>
            )}
          </>
        )}
      </div>

      {/* Free movers */}
      <input type="hidden" name="deal_free" value={free || ""} />
      <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
        <span className="min-w-0 text-sm">
          <span className="block font-semibold text-ink">Free extra mover</span>
          <span className="block text-xs text-muted">Shows the customer a &quot;no charge today&quot; line.</span>
        </span>
        <span className="flex shrink-0 items-center gap-1">
          <button type="button" aria-label="One less free mover" disabled={free <= 0} onClick={() => onChange({ ...deal, free_movers: free - 1 })} className="press grid h-10 w-10 place-items-center rounded-lg border border-line text-lg text-ink disabled:opacity-40">
            −
          </button>
          <span className="w-6 text-center font-semibold tabular-nums text-ink">{free}</span>
          <button type="button" aria-label="One more free mover" disabled={free >= maxFree} onClick={() => onChange({ ...deal, free_movers: free + 1 })} className="press grid h-10 w-10 place-items-center rounded-lg border border-line text-lg text-ink disabled:opacity-40">
            +
          </button>
        </span>
      </div>

      {/* Discount */}
      <input type="hidden" name="deal_kind" value={deal.discount_kind ?? "$"} />
      <input type="hidden" name="deal_value" value={s(deal.discount_value)} />
      <input type="hidden" name="deal_reason" value={deal.discount_value ? (deal.discount_reason ?? "") : ""} />
      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <span className="text-sm font-semibold text-ink">Discount</span>
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg p-1" role="radiogroup" aria-label="Discount type">
            {(["$", "%"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={(deal.discount_kind ?? "$") === k}
                onClick={() => onChange({ ...deal, discount_kind: k })}
                className={`press h-9 w-10 rounded-lg text-sm font-semibold ${(deal.discount_kind ?? "$") === k ? "bg-card text-ink shadow-sm" : "text-muted"}`}
              >
                {k === "$" ? "$ off" : "% off"}
              </button>
            ))}
          </div>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step={deal.discount_kind === "%" ? 1 : 5}
            aria-label="Discount amount"
            value={s(deal.discount_value)}
            onChange={set("discount_value")}
            placeholder={deal.discount_kind === "%" ? "e.g. 10" : "e.g. 50"}
            className={input}
          />
        </div>
        {!!deal.discount_value && (
          <input value={deal.discount_reason ?? ""} onChange={set("discount_reason")} maxLength={80} placeholder="Reason the customer sees, e.g. Military, Senior, Returning customer" aria-label="Discount reason" className={input} />
        )}
      </div>
    </div>
  );
}
