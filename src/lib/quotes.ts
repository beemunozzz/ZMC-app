// Quotes: types, labels and the reply text. Safe to use on the server and the phone.
import { fmtDayLong, fmtTime } from "./dates";
import { ourTruckName, type House, type Stop, type Truck } from "./jobs";
import { REFER_ITEMS, money, parseDeal, priceQuote, type Deal, type Prices } from "./pricing";

/** Lead stages: new -> contacted -> quoted -> follow_up -> booked / lost. "declined" is the old word for lost. */
export type QuoteStatus = "new" | "contacted" | "quoted" | "follow_up" | "booked" | "lost" | "declined";
export const OPEN_STAGES: QuoteStatus[] = ["new", "contacted", "quoted", "follow_up"];
export const isOpen = (s: QuoteStatus) => OPEN_STAGES.includes(s);
export const isLost = (s: QuoteStatus) => s === "lost" || s === "declined";

/** Why a lead didn't book (so Zach can see if he's losing on price, speed or dates). */
export const LOST_REASONS = ["Price too high", "Date not available", "Went with another company", "No reply / just shopping", "Moving themselves", "Other"];

export type Quote = {
  id: string;
  status: QuoteStatus;
  customer_name: string;
  customer_phone: string;
  heard_from: string;
  move_date: string | null;
  start_time: string | null;
  job_type: string;
  pickup_address: string;
  pickup_house: House;
  dropoff_address: string;
  dropoff_house: House;
  /** Stops in between, in order. */
  stops?: Stop[];
  size: string;
  heavy_items: string;
  notes: string;
  truck: Truck;
  truck_size?: string;
  deal?: import("./pricing").Deal | null;
  movers: number;
  est_hours: number | null;
  miles_out: number | null;
  miles_between: number | null;
  miles_back: number | null;
  quote_total: number | null;
  nte: number | null;
  job_id: string | null;
  created_at: string;
  /** Drive time shop -> first pickup and last drop-off -> shop, in minutes. */
  drive_out_min: number | null;
  drive_back_min: number | null;
  /** Hourly, or a flat price (for long days). */
  pricing: "hourly" | "flat";
  flat_price: number | null;
  /** OWNER ONLY: the "Our truck cost" panel's choices (quotes are an owner-only table). */
  truck_cost: Partial<import("./truck-cost").TruckChoices> & { rate_mode?: "standard" | "atCost" | "manual" };
  /** Older fixed crew rate (null = none). */
  rate_override: number | null;
  /** Truck at cost: the truck's share per hour (null = standard all-inclusive rate). */
  truck_rate: number | null;
  /** The customer's private link (made by "Send to customer"), and what happened to it. */
  share_token: string | null;
  sent_at: string | null;
  accepted_at: string | null;
  customer_signed_name: string | null;
  /** Leads board and follow-ups. */
  contacted_at: string | null;
  lost_reason: string;
  view_count: number;
  last_viewed_at: string | null;
  followups: number;
  last_followup_at: string | null;
  valid_until: string | null;
  /** Referrals: a customer's name, and/or a partner (realtor, apartment manager...). */
  referred_by: string;
  partner_id: string | null;
  referral_thanked_at: string | null;
  email: string;
  source: string;
};

export const QUOTE_COLUMNS =
  "id, status, customer_name, customer_phone, heard_from, move_date, start_time, job_type, pickup_address, pickup_house, dropoff_address, dropoff_house, stops, size, heavy_items, notes, truck, truck_size, deal, movers, est_hours, miles_out, miles_between, miles_back, quote_total, nte, job_id, created_at, drive_out_min, drive_back_min, pricing, flat_price, truck_cost, rate_override, truck_rate, share_token, sent_at, accepted_at, customer_signed_name, contacted_at, lost_reason, view_count, last_viewed_at, followups, last_followup_at, valid_until, referred_by, partner_id, referral_thanked_at, email, source";

export const QUOTE_STATUS: Record<QuoteStatus, { label: string; cls: string }> = {
  new: { label: "New", cls: "bg-warn/12 text-warn" },
  contacted: { label: "Contacted", cls: "bg-tape/20 text-ink" },
  quoted: { label: "Quoted", cls: "bg-primary/10 text-primary" },
  follow_up: { label: "Follow up", cls: "bg-warn/12 text-warn" },
  booked: { label: "Booked", cls: "bg-ok/12 text-ok" },
  lost: { label: "Lost", cls: "bg-line text-muted" },
  declined: { label: "Lost", cls: "bg-line text-muted" },
};

export const HEARD_FROM = [
  "Google",
  "Facebook",
  "A friend or family member",
  "A realtor",
  "A cleaning company",
  "Repeat customer",
  "Other",
];

/** The ready-to-send reply for the customer. Never mentions our costs. */
export function quoteText(
  q: Pick<
    Quote,
    "customer_name" | "move_date" | "start_time" | "truck" | "heavy_items" | "movers" | "est_hours" | "miles_out" | "miles_between" | "miles_back" | "nte" | "drive_out_min" | "drive_back_min" | "pricing" | "flat_price" | "rate_override" | "truck_rate"
  > & { truck_size?: string; deal?: Deal | null },
  s: Prices,
) {
  const p = priceQuote(q, s);
  const first = q.customer_name.trim().split(/\s+/)[0] || "there";
  const when = q.move_date ? ` on ${fmtDayLong(q.move_date)}${q.start_time ? ` at ${fmtTime(q.start_time)}` : ""}` : "";
  const nte = Number(q.nte) || 0;
  const flat = q.pricing === "flat" && Number(q.flat_price) > 0;
  const crew = `${p.movers} movers${p.allIn ? ` and ${ourTruckName(q.truck_size)}` : ""}`;
  const rateLine = p.allIn
    ? `Our rate is ${money(p.hourlyRate)} per hour for ${p.movers} movers and the truck, gas and mileage included, with a ${s.min_hours}-hour minimum.`
    : `Our rate is ${money(p.moverRate)} per mover per hour with a ${s.min_hours}-hour minimum.`;
  const d = q.deal ? parseDeal(q.deal) : null;
  const gift = flat ? (d?.flat_gift ?? 0) : p.gift;
  const off = flat ? (d?.flat_discount ?? 0) : p.discount;
  const reason = d?.discount_reason?.trim();
  const dealLine = [
    gift ? `${p.freeMovers > 1 ? `${p.freeMovers} extra movers` : "An extra mover"} at no charge (a ${money(gift)} value)` : "",
    off ? `${money(off)} off${reason ? ` (${reason})` : ""}` : "",
  ].filter(Boolean);
  return [
    `Hi ${first}, thanks for reaching out to Zachery's Moving Co.!`,
    `For your move${when}, we'd send ${crew}.`,
    flat
      ? `Flat rate for the whole move: ${money(Number(q.flat_price))}.`
      : `Estimate: about ${p.hours} hours on the clock, ${money(p.total)} total.${nte ? ` Written not-to-exceed price: ${money(nte)}.` : ""}`,
    dealLine.length ? `That price includes ${dealLine.join(" and ")}.` : "",
    flat ? "" : `${rateLine} The clock starts when we arrive and stops when the last item is unloaded.${p.travel ? ` It includes ${money(p.travel)} for travel time to and from our shop.` : ""}`,
    REFER_ITEMS.test(q.heavy_items) ? "We don't move pianos or hot tubs ourselves, but we'll connect you with a specialist." : "",
    `Reply YES to book, or call/text ${s.business_phone} with any questions.`,
  ]
    .filter(Boolean)
    .join("\n");
}
