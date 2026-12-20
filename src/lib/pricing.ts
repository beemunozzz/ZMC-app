// ZMC pricing rules (Dec 2026). Every number comes from the Prices page (the `settings` table),
// so Zach can change prices without touching code. Safe to use on the server and the phone.
//
// Customer pricing:
// - Labor only (customer's truck): rate per mover per hour (default $75).
// - All-inclusive (2 movers + our 26' truck): one hourly rate ($195 local, $215 when the pickup is
//   far_miles+ from the shop). Extra movers add the per-mover rate. Gas and mileage included.
// - 3-hour minimum. The clock runs from arrival at the first address to the end of unloading.
// - Travel (shop -> first pickup + last drop-off -> shop, by drive TIME): under 2 h free;
//   2 to under 3 h = 1 extra hour per mover; 3 h+ = half the travel time per mover.
// - Overtime: billed hours past the 8th are paid at 1.5x the labor part of the rate.
// - Flat rate (owner's choice for long days): see flatRate().
//
// The old rules ($65/hr, 2-hour minimum, 25 free miles, $1/mile truck) are no longer used.

export type Prices = {
  rate: number; // $ per mover per hour (labor only, extra movers, and the floor)
  min_hours: number; // billed hours are never less than this
  min_movers: number;
  allin_rate: number; // all-inclusive: movers included + our truck, per hour, local
  allin_far_rate: number; // ...when the pickup is far_miles or more from the shop
  far_miles: number;
  allin_movers: number; // movers included in the all-inclusive rate
  travel_free_hours: number; // total travel under this: no charge
  travel_mid_hours: number; // from free_hours to under this: travel_mid_charge hours per mover
  travel_mid_charge: number;
  travel_long_share: number; // at mid_hours or more: this share of the travel time per mover
  long_day_hours: number; // longer than this = long day (flag; overtime after this many billed hours)
  ot_multiplier: number; // overtime pay on the labor part of the rate
  long_day_bonus: number; // flat rate: bonus per mover on long days
  materials: number; // per job: OUR expense (not charged to the customer)
  water: number; // per job: OUR expense (not charged to the customer)
  nte_cushion_hours: number; // suggested not-to-exceed = estimate + this many hours
  business_phone: string;
  expect_url: string; // "What to expect" page, linked in texts
  zelle: string; // phone or email
  cashapp: string; // $cashtag
  venmo: string; // @username
  apple_cash: string; // phone number
  review_url: string; // Zach's Google review link (happy customers get it after rating the move)
  cancellation_policy: string; // short text on the customer's estimate
  rentcast_monthly_limit: number; // house lookups per month (free plan: 50)
};

export const DEFAULT_PRICES: Prices = {
  rate: 75,
  min_hours: 3,
  min_movers: 2,
  allin_rate: 195,
  allin_far_rate: 215,
  far_miles: 45,
  allin_movers: 2,
  travel_free_hours: 2,
  travel_mid_hours: 3,
  travel_mid_charge: 1,
  travel_long_share: 0.5,
  long_day_hours: 8,
  ot_multiplier: 1.5,
  long_day_bonus: 100,
  materials: 20,
  water: 5,
  nte_cushion_hours: 1,
  business_phone: "(209) 326-5601",
  expect_url: "",
  zelle: "",
  cashapp: "",
  venmo: "",
  apple_cash: "",
  review_url: "",
  cancellation_policy: "",
  rentcast_monthly_limit: 45,
};

export const PRICE_COLUMNS =
  "rate, min_hours, min_movers, allin_rate, allin_far_rate, far_miles, allin_movers, travel_free_hours, travel_mid_hours, travel_mid_charge, travel_long_share, long_day_hours, ot_multiplier, long_day_bonus, materials, water, nte_cushion_hours, business_phone, expect_url, zelle, cashapp, venmo, apple_cash, review_url, cancellation_policy, rentcast_monthly_limit";

export type QuoteInputs = {
  movers: number | string | null;
  /** Hours on the clock: arrival at the first address to the end of unloading (drive between addresses included). */
  est_hours: number | string | null;
  miles_out: number | string | null;
  miles_between: number | string | null;
  miles_back: number | string | null;
  truck: import("./jobs").Truck;
  /** Drive time, shop -> first pickup (minutes). */
  drive_out_min?: number | string | null;
  /** Drive time, last drop-off -> shop (minutes). */
  drive_back_min?: number | string | null;
  /** Older: a fixed hourly rate for the whole crew. Kept for saved quotes; new quotes use truck_rate. */
  rate_override?: number | string | null;
  /** Truck at cost: the truck's share per hour. Rate = movers x labor rate + this (follows the number of movers). */
  truck_rate?: number | string | null;
  /** Special rates, a free mover and a discount (see Deal). */
  deal?: Deal | null;
};

/**
 * A customer's deal on one quote / job / invoice (saved as a copy, so later price changes don't touch it):
 * - Special rates (returning customers keep their old rates): rate per mover, the rate for each mover past
 *   the 2nd, and the all-inclusive rate with our truck. Blank = the normal price.
 * - Free movers: extra movers we bring at no charge. Shown to the customer as a "no charge" line.
 * - Discount: $ off or % off, with a reason. Shown to the customer as its own line.
 */
export type Deal = {
  rate?: number | null;
  extra_rate?: number | null;
  allin_rate?: number | null;
  /** e.g. "Returning customer: 2024 rates" */
  label?: string;
  free_movers?: number;
  discount_kind?: "$" | "%";
  discount_value?: number;
  discount_reason?: string;
  /** Flat-rate quotes only: what the free mover and the discount took off (the flat price is already after them). */
  flat_gift?: number;
  flat_discount?: number;
};

/** Read a deal from a saved row (anything missing = no deal). */
export function parseDeal(raw: unknown): Deal {
  const d = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const n = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v) * 100) / 100 : null);
  return {
    rate: n(d.rate),
    extra_rate: n(d.extra_rate),
    allin_rate: n(d.allin_rate),
    label: typeof d.label === "string" ? d.label.slice(0, 80) : "",
    free_movers: Math.min(5, Math.max(0, Math.round(Number(d.free_movers) || 0))),
    discount_kind: d.discount_kind === "%" ? "%" : "$",
    discount_value: n(d.discount_value) ?? 0,
    discount_reason: typeof d.discount_reason === "string" ? d.discount_reason.slice(0, 80) : "",
    flat_gift: n(d.flat_gift) ?? 0,
    flat_discount: n(d.flat_discount) ?? 0,
  };
}

/** True when the deal has special rates. */
export const hasSpecialRates = (d?: Deal | null) => !!d && !!(d.rate || d.extra_rate || d.allin_rate);

/** Hourly rates are rounded to the nearest $5. */
export const roundTo5 = (n: number) => Math.round(n / 5) * 5;

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Travel charge: hours per mover for a total travel time (hours). */
export function travelHoursPerMover(travelHours: number, s: Prices) {
  if (travelHours < s.travel_free_hours) return 0;
  if (travelHours < s.travel_mid_hours) return s.travel_mid_charge;
  return round2(travelHours * s.travel_long_share);
}

/** Hourly price. `extraHours` adds hours on the clock (used for the not-to-exceed cushion). */
export function priceQuote(q: QuoteInputs, s: Prices, extraHours = 0) {
  const deal = q.deal ? parseDeal(q.deal) : null;
  const movers = Math.max(s.min_movers, Math.round(num(q.movers)) || s.min_movers);
  const hours = Math.max(s.min_hours, num(q.est_hours) + extraHours);
  const allIn = q.truck === "ours"; // "theirs" and "none" are labor only
  const far = allIn && num(q.miles_out) >= s.far_miles;

  // Labor per mover per hour: the normal rate, or the customer's special rates.
  const moverRate = deal?.rate || s.rate;
  const extraRate = deal?.extra_rate || moverRate;
  const included = Math.min(movers, s.allin_movers);
  /** The crew's labor per hour (no truck). */
  const laborPerHour = included * moverRate + Math.max(0, movers - s.allin_movers) * extraRate;

  // The hourly rate for the whole crew.
  const baseRate = deal?.allin_rate || (far ? s.allin_far_rate : s.allin_rate);
  const extraMovers = allIn ? Math.max(0, movers - s.allin_movers) : 0;
  const standardRate = allIn ? baseRate + extraMovers * extraRate : laborPerHour;
  const truckRate = allIn ? num(q.truck_rate) : 0;
  const override = num(q.rate_override);
  const hourlyRate = truckRate > 0 ? laborPerHour + truckRate : override > 0 ? override : standardRate;
  const adjusted = hourlyRate !== standardRate;
  /** The part of an all-inclusive hour that pays for the truck (customer side). */
  const truckPerHour = allIn ? Math.max(0, hourlyRate - laborPerHour) : 0;

  // Overtime: billed hours past long_day_hours pay ot_multiplier on the labor part.
  const regularHours = Math.min(hours, s.long_day_hours);
  const otHours = Math.max(0, hours - s.long_day_hours);
  const otRate = hourlyRate + (s.ot_multiplier - 1) * laborPerHour;
  const clock = round2(hourlyRate * regularHours + otRate * otHours);

  // Travel time to and from the shop.
  const driveOut = num(q.drive_out_min);
  const driveBack = num(q.drive_back_min);
  const travelHours = round2((driveOut + driveBack) / 60);
  const travelPerMover = travelHoursPerMover(travelHours, s);
  const travel = round2(travelPerMover * laborPerHour);

  const dayHours = round2(hours + travelHours);
  const longDay = dayHours > s.long_day_hours;
  // Materials and crew water are our expense: tracked on the owner's side, never charged to the customer.
  const supplies = s.materials + s.water;
  const subtotal = round2(clock + travel);
  const truckMiles = num(q.miles_out) + num(q.miles_between) + num(q.miles_back);

  // Free movers: the last movers on the job, at no charge (their clock, overtime and travel).
  const freeMovers = Math.max(0, Math.min(deal?.free_movers ?? 0, movers - s.min_movers)); // only extra movers can be free
  const freeRate = movers > s.allin_movers ? extraRate : moverRate;
  const gift = round2(freeMovers * freeRate * (regularHours + otHours * s.ot_multiplier + travelPerMover));
  const discount = dealDiscount(subtotal - gift, deal);
  const total = round2(subtotal - gift - discount);

  return {
    movers,
    hours,
    allIn,
    far,
    moverRate,
    extraRate,
    laborPerHour,
    hourlyRate,
    standardRate,
    adjusted,
    truckPerHour,
    regularHours,
    otHours,
    otRate,
    clock,
    travelHours,
    travelPerMover,
    travel,
    dayHours,
    longDay,
    supplies,
    subtotal,
    freeMovers,
    freeRate,
    gift,
    discount,
    total,
    truckMiles,
    // Older names, still used by saved invoices: labor = time on the clock, trip = travel, truck = 0 (included).
    labor: clock,
    trip: travel,
    truck: 0,
  };
}

/** The discount in dollars on an amount ($ off, or % off), never more than the amount. */
export function dealDiscount(amount: number, deal?: Deal | null) {
  const v = deal?.discount_value ?? 0;
  if (!deal || v <= 0 || amount <= 0) return 0;
  return round2(Math.min(amount, deal.discount_kind === "%" ? (amount * Math.min(v, 100)) / 100 : v));
}

/** "Discount (Military, 10%)" */
export function discountLabel(deal?: Deal | null) {
  if (!deal) return "Discount";
  const bits = [deal.discount_reason?.trim(), deal.discount_kind === "%" ? `${deal.discount_value}%` : ""].filter(Boolean);
  return `Discount${bits.length ? ` (${bits.join(", ")})` : ""}`;
}

/** The customer's "minus" lines: a free mover and a discount (flat prices use the amounts saved with the deal). */
export function dealLines(q: { deal?: Deal | null }, p: { gift: number; discount: number; freeMovers: number }, flat: boolean) {
  const d = q.deal ? parseDeal(q.deal) : null;
  if (!d) return [];
  const gift = flat ? (d.flat_gift ?? 0) : p.gift;
  const off = flat ? (d.flat_discount ?? 0) : p.discount;
  return [
    ...(gift > 0 ? [{ label: giftLabel(Math.max(1, d.free_movers ?? 1)), amount: gift }] : []),
    ...(off > 0 ? [{ label: discountLabel(d), amount: off }] : []),
  ];
}

/** "Extra mover, no charge today" */
export const giftLabel = (n: number) => (n > 1 ? `${n} extra movers, no charge today` : "Extra mover, no charge today");

/** Estimate plus the cushion hours, rounded up to the next $10. */
export function suggestedNte(q: QuoteInputs, s: Prices) {
  return Math.ceil(priceQuote(q, s, s.nte_cushion_hours).total / 10) * 10;
}

/**
 * Flat rate for long days: all day hours (clock + travel) x movers x the floor rate,
 * + the long-day bonus per mover, + the margin on that labor, + our truck and supplies at cost (no margin). Rounded up to $10.
 */
export function flatRate(q: QuoteInputs, s: Prices, truckCost: number, margin: number) {
  const p = priceQuote(q, s);
  const labor = round2(p.dayHours * p.laborPerHour);
  const bonus = p.longDay ? p.movers * s.long_day_bonus : 0;
  const truck = p.allIn ? truckCost : 0;
  const supplies = p.supplies;
  const subtotal = round2(labor + bonus + truck + supplies);
  // The margin is on labor only: the truck is passed through at cost.
  const marginAmount = round2((labor + bonus) * margin);
  const listTotal = Math.ceil((subtotal + marginAmount) / 10) * 10;
  // A free mover takes off his share of the labor (day hours, bonus and margin); then the discount.
  // (rounded down to $10, so the flat price stays a round number)
  const gift = p.freeMovers ? Math.floor((p.freeMovers * (p.dayHours * p.freeRate + (p.longDay ? s.long_day_bonus : 0)) * (1 + margin)) / 10) * 10 : 0;
  const discount = dealDiscount(listTotal - gift, q.deal ? parseDeal(q.deal) : null);
  const total = round2(listTotal - gift - discount);
  return { dayHours: p.dayHours, movers: p.movers, labor, bonus, truck, supplies, subtotal, margin, marginAmount, listTotal, gift, discount, total };
}

export const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });

/** "1 h 05 min" from hours. */
export const fmtDuration = (h: number) => {
  const m = Math.round(h * 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")} min` : ""}`;
};

/** Typed drive time -> minutes. Accepts "45", "1:30", "1.5h", "1 h 30", "90 min". Empty or bad = null. */
export function parseDrive(raw: string): number | null {
  const t = raw.trim().toLowerCase();
  if (!t) return null;
  let m = t.match(/^(\d+):(\d{1,2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = t.match(/^(\d+(?:\.\d+)?)\s*h(?:rs?|ours?)?\s*(?:(\d+)\s*m(?:in)?)?$/);
  if (m) return Math.round(Number(m[1]) * 60 + Number(m[2] ?? 0));
  m = t.match(/^(\d+(?:\.\d+)?)\s*(?:m|min|mins|minutes)?$/);
  if (m) return Math.round(Number(m[1]));
  return null;
}

export const REFER_ITEMS = /piano|hot ?tub|jacuzzi|spa tub/i;

/**
 * Invoice math: the same hourly and travel rules, but no materials, water or extra lines.
 * A job booked at a flat rate is billed at that flat rate.
 */
export function priceInvoice(q: QuoteInputs, s: Prices, flatPrice?: number | null) {
  const p = priceQuote(q, s);
  if (flatPrice != null && flatPrice > 0) {
    // The flat price is already after the free mover and the discount; their amounts are kept for the lines.
    const d = q.deal ? parseDeal(q.deal) : null;
    const gift = d?.flat_gift ?? 0;
    const discount = d?.flat_discount ?? 0;
    const list = round2(flatPrice + gift + discount);
    return { ...p, supplies: 0, clock: list, labor: list, travel: 0, trip: 0, subtotal: list, gift, discount, total: flatPrice, flat: true as const };
  }
  return { ...p, supplies: 0, flat: false as const };
}
