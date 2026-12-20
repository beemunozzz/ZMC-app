// Jobs: types, labels and small helpers. Safe to use on both the server and the phone.
import { fmtMinutes, fmtTime, minutes } from "./dates";

export type JobStatus = "booked" | "confirmed" | "done" | "canceled";
export type Truck = "ours" | "theirs" | "none";

/** Who brings the truck. "No truck": e.g. moving things around the same property (priced like labor only). */
export const TRUCK_LABEL: Record<Truck, string> = { ours: "ZMC provides the truck", theirs: "Customer provides the truck", none: "No truck" };
export const TRUCKS = Object.keys(TRUCK_LABEL) as Truck[];
/** Truck size, when known (blank = not known). Prices still assume our 26' box truck. */
export const TRUCK_SIZES = ["26' box truck", "20' box truck", "15' box truck", "10' box truck", "Cargo van", "Pickup truck", "Pickup + trailer", "Trailer"];
export const parseTruckSize = (v: string) => (TRUCK_SIZES.includes(v) ? v : "");
/** "our 26' box truck" / "our pickup truck" (customer-facing). Blank size = the usual 26' box truck. */
export const ourTruckName = (size?: string | null) => `our ${(size || TRUCK_SIZES[0]).replace(/^Pickup/, "pickup").replace(/^Cargo/, "cargo").replace(/^Trailer/, "trailer")}`;
/** "ZMC provides the truck · Pickup truck" */
export const truckLine = (truck: Truck, size?: string | null) => [TRUCK_LABEL[truck] ?? TRUCK_LABEL.ours, truck !== "none" ? size : ""].filter(Boolean).join(" · ");
export const parseTruck = (v: string): Truck | null => (TRUCKS.includes(v as Truck) ? (v as Truck) : null);

export type House = {
  type?: string;
  gated?: string;
  stories?: string;
  beds?: string;
  baths?: string;
  sqft?: string;
  garage?: string;
  built?: string;
  /** Storage unit, office and assisted living (Dec 2026). */
  unit?: string; // unit or room number
  unit_size?: string; // storage: "10×10"
  full?: string; // storage: how full
  access?: string; // storage: drive-up / inside
  room?: string; // assisted living: studio, 1 bed...
  floor?: string;
  elevator?: string;
  dock?: string; // office: loading dock
  desks?: string; // office: desks / workstations
  /** Only when Gated is Yes. Shown to the crew on the job, never on the customer's estimate or invoice. */
  gate_code?: string;
};

/** A stop between the first pickup and the final drop-off (Dec 2026). */
export type Stop = { kind: "pickup" | "dropoff"; address: string; house: House };
export const MAX_STOPS = 6;

/** Every address in order: first pickup, the stops in between, final drop-off. Empty addresses left out. */
export function allStops(j: { pickup_address: string; pickup_house: House | null; dropoff_address: string; dropoff_house: House | null; stops?: Stop[] | null }) {
  const mid = (j.stops ?? []).filter((s) => s?.address?.trim());
  const list: { label: string; kind: "pickup" | "dropoff"; address: string; house: House }[] = [];
  if (j.pickup_address) list.push({ label: "Pickup", kind: "pickup", address: j.pickup_address, house: j.pickup_house ?? {} });
  mid.forEach((s, i) => list.push({ label: `Stop ${i + 2} · ${s.kind === "pickup" ? "Pickup" : "Drop-off"}`, kind: s.kind, address: s.address, house: s.house ?? {} }));
  if (j.dropoff_address) list.push({ label: mid.length ? "Final drop-off" : "Drop-off", kind: "dropoff", address: j.dropoff_address, house: j.dropoff_house ?? {} });
  return list;
}

export type Job = {
  id: string;
  job_date: string;
  start_time: string | null;
  est_hours: number | null;
  pickup_address: string;
  pickup_house: House;
  dropoff_address: string;
  dropoff_house: House;
  /** Stops in between, in order (empty for a simple A to B move). */
  stops?: Stop[];
  customer_name: string;
  customer_phone: string;
  job_type: string;
  truck: Truck;
  /** "26' box truck", "Pickup truck", ... blank = not known. */
  truck_size?: string;
  deal?: import("./pricing").Deal | null;
  status: JobStatus;
  movers_needed: number;
  lead_id: string | null;
  crew_ids: string[];
  heavy_items: string;
  notes: string;
  nte: number | null;
  quote_id: string | null;
  /** Where the crew meets: the shop (Zach's house) or the job site. */
  meet_at: "shop" | "site";
  /** Drive time shop -> pickup that Zach typed in (minutes). Null = worked out automatically. */
  drive_min: number | null;
  miles_out: number | null;
  /** Extra load-up checklist items for this job only (one per line). */
  load_extra: string;
  /** Our truck only: when the rental (U-Haul) was booked. Null = not reserved yet. */
  truck_reserved_at?: string | null;
  /** The last forecast for this job, kept after the day passes (src/lib/weather-saved.ts). */
  wx_saved?: import("./weather-saved").SavedJobWx | null;
  /** Confirmation texts sent 7 and 2 days before the move. */
  confirm7_sent_at?: string | null;
  confirm2_sent_at?: string | null;
  /** Crew lead's taps on the day: Arrived -> Loaded, leaving -> At drop-off -> Done. */
  arrived_at?: string | null;
  loaded_at?: string | null;
  at_dropoff_at?: string | null;
  done_at?: string | null;
  thanked_at?: string | null;
};

export const JOB_COLUMNS =
  "id, job_date, start_time, est_hours, pickup_address, pickup_house, dropoff_address, dropoff_house, stops, customer_name, customer_phone, job_type, truck, truck_size, deal, status, movers_needed, lead_id, crew_ids, heavy_items, notes, nte, quote_id, meet_at, drive_min, miles_out, load_extra, truck_reserved_at, wx_saved, confirm7_sent_at, confirm2_sent_at, arrived_at, loaded_at, at_dropoff_at, done_at, thanked_at";

export const JOB_TYPES = [
  "Full move",
  "Partial move",
  "Garage only",
  "Same property",
  "Load only",
  "Unload only",
  "Item pickup / delivery",
  "Storage unit",
  "Pod load/unload",
  "Office move",
  "Labor only",
];

export const STATUS: Record<JobStatus, { label: string; cls: string }> = {
  booked: { label: "Booked", cls: "bg-primary/10 text-primary" },
  confirmed: { label: "Confirmed", cls: "bg-ok/12 text-ok" },
  done: { label: "Done", cls: "bg-line text-muted" },
  canceled: { label: "Canceled", cls: "bg-bad/10 text-bad" },
};

export const STORAGE = "Storage unit";
export const OFFICE = "Office / business";
export const ASSISTED = "Assisted living";
export const HOUSE_TYPES = ["House", "Condo", "Townhouse", "Apartment", "Mobile home", "Duplex", STORAGE, OFFICE, ASSISTED];

type HouseField = { key: keyof House; label: string; options?: string[]; placeholder?: string; mode?: "numeric" | "decimal" };
const FLOORS = ["1", "2", "3", "4", "5", "6+"];
const F: Record<keyof House, HouseField> = {
  type: { key: "type", label: "Type", options: HOUSE_TYPES },
  gated: { key: "gated", label: "Gated", options: ["Yes", "No"] },
  stories: { key: "stories", label: "Stories", options: ["1", "2", "3"] },
  beds: { key: "beds", label: "Beds", mode: "numeric" },
  baths: { key: "baths", label: "Baths", mode: "decimal", placeholder: "2.5" },
  sqft: { key: "sqft", label: "Sq ft", mode: "numeric" },
  garage: { key: "garage", label: "Garage spaces", mode: "numeric", placeholder: "0 = none" },
  built: { key: "built", label: "Year built", mode: "numeric" },
  unit: { key: "unit", label: "Unit #", placeholder: "214" },
  gate_code: { key: "gate_code", label: "Gate code", placeholder: "#1234" },
  unit_size: { key: "unit_size", label: "Unit size", options: ["5×5", "5×10", "5×15", "10×10", "10×15", "10×20", "10×25", "10×30"] },
  full: { key: "full", label: "How full", options: ["¼ full", "½ full", "¾ full", "Full", "Packed tight"] },
  access: { key: "access", label: "Access", options: ["Drive-up", "Inside, ground floor", "Inside, upstairs (elevator)", "Inside, upstairs (stairs)"] },
  room: { key: "room", label: "Room size", options: ["Studio", "1 bed", "2 bed"] },
  floor: { key: "floor", label: "Floor", options: FLOORS },
  elevator: { key: "elevator", label: "Elevator", options: ["Yes", "Freight elevator", "No, stairs"] },
  dock: { key: "dock", label: "Loading dock", options: ["Yes", "No"] },
  desks: { key: "desks", label: "Desks", mode: "numeric", placeholder: "Workstations" },
};

/** Every detail box (the server reads these names). */
export const HOUSE_FIELDS: HouseField[] = Object.values(F);

/** The boxes that fit a type of property. Homes keep the original 8. */
export function houseFieldsFor(type: string | undefined, gated?: string): HouseField[] {
  // Type and its number sit side by side, then Gated and its code (the code only when gated).
  const unit = (label: string) => ({ ...F.unit, label });
  const gate = gated === "Yes" ? [F.gated, F.gate_code] : [F.gated];
  const pick = (...k: (keyof House)[]) => k.map((x) => F[x]);
  if (type === STORAGE) return [F.type, unit("Unit #"), ...gate, ...pick("unit_size", "full", "access")];
  if (type === OFFICE) return [F.type, unit("Suite #"), ...gate, ...pick("sqft", "floor", "elevator", "dock", "desks")];
  if (type === ASSISTED) return [F.type, unit("Room #"), ...gate, ...pick("room", "floor", "elevator")];
  if (type === "Apartment" || type === "Condo") return [F.type, unit("Apt #"), ...gate, ...pick("floor", "elevator", "beds", "baths", "sqft")];
  return [F.type, ...gate, ...pick("stories", "beds", "baths", "sqft", "garage", "built")];
}

/** Gate code line for the crew ("Gate code #1234"), or "". */
export const gateLine = (h: House | null | undefined) => (h && /^y/i.test(h.gated ?? "") && h.gate_code?.trim() ? `Gate code ${h.gate_code.trim()}` : "");

/** A home: RentCast, Zillow and "See the house" fit. Storage, offices and assisted living don't. */
export const isHome = (type: string | undefined) => type !== STORAGE && type !== OFFICE && type !== ASSISTED;

/** Stairs to carry things up or down at this address (2+ story home, an upper floor without an elevator, an upstairs storage unit). */
export function hasStairs(h: House | null | undefined) {
  if (!h) return false;
  if (h.type === STORAGE) return h.access === "Inside, upstairs (stairs)";
  if (h.type === OFFICE || h.type === ASSISTED || h.type === "Apartment" || h.type === "Condo") return !!h.floor && h.floor !== "1" && h.elevator === "No, stairs";
  return Number(h.stories) >= 2;
}

const ordinal = (f: string) => (f === "6+" ? "6th floor or higher" : `${f}${f === "1" ? "st" : f === "2" ? "nd" : f === "3" ? "rd" : "th"} floor`);

/** "House · 2 stories · 3 bed · 2.5 bath · 1,878 sq ft · 2-car garage · built 1998" */
export function houseLine(h: House | null | undefined) {
  if (!h) return "";
  const v = (k: keyof House) => String(h[k] ?? "").trim();
  const parts: string[] = [];
  if (v("type")) parts.push(v("type"));
  if (!isHome(v("type")) || v("floor") || v("unit")) {
    if (v("unit")) parts.push(h.type === ASSISTED ? `room ${v("unit")}` : h.type === OFFICE ? `suite ${v("unit")}` : h.type === STORAGE ? `#${v("unit")}` : `apt ${v("unit")}`);
    if (v("unit_size")) parts.push(v("unit_size"));
    if (v("full")) parts.push(v("full"));
    if (v("access")) parts.push(v("access").toLowerCase());
    if (v("room")) parts.push(v("room"));
    if (v("beds")) parts.push(`${v("beds")} bed`);
    if (v("baths")) parts.push(`${v("baths")} bath`);
    if (v("sqft")) {
      const n = Number(v("sqft").replace(/,/g, ""));
      parts.push(n ? `${n.toLocaleString("en-US")} sq ft` : `${v("sqft")} sq ft`);
    }
    if (v("floor")) parts.push(ordinal(v("floor")));
    if (v("elevator")) parts.push(v("elevator") === "Yes" ? "elevator" : v("elevator") === "No, stairs" ? "no elevator" : "freight elevator");
    if (v("dock") === "Yes") parts.push("loading dock");
    if (v("desks")) parts.push(`${v("desks")} desks`);
    if (/^y/i.test(v("gated"))) parts.push("gated");
    return parts.join(" · ");
  }
  if (v("stories")) parts.push(v("stories") === "1" ? "1 story" : `${v("stories")} stories`);
  if (v("beds")) parts.push(`${v("beds")} bed`);
  if (v("baths")) parts.push(`${v("baths")} bath`);
  if (v("sqft")) {
    const n = Number(v("sqft").replace(/,/g, ""));
    parts.push(n ? `${n.toLocaleString("en-US")} sq ft` : `${v("sqft")} sq ft`);
  }
  if (v("garage")) parts.push(/^0$|^no(ne)?$/i.test(v("garage")) ? "no garage" : `${v("garage")}-car garage`);
  if (v("built")) parts.push(`built ${v("built")}`);
  if (/^y/i.test(v("gated"))) parts.push("gated");
  return parts.join(" · ");
}

/** "Stockton → Lodi", or "Stockton → Lodi · +1 stop" when there are stops in between. */
export function routeCities(j: { pickup_address: string; dropoff_address: string; stops?: Stop[] | null }) {
  const n = (j.stops ?? []).filter((s) => s?.address?.trim()).length;
  const r = [cityOf(j.pickup_address), cityOf(j.dropoff_address)].filter(Boolean).join(" → ");
  return r && n ? `${r} · +${n} stop${n === 1 ? "" : "s"}` : r;
}

/** "123 Main St, Lodi, CA 95240" -> "Lodi" */
export function cityOf(address: string) {
  const parts = address.split(",").map((s) => s.trim()).filter(Boolean);
  return parts.length >= 2 ? parts[1] : parts[0] ?? "";
}

const q = encodeURIComponent;
export const navigateUrl = (a: string) => `https://www.google.com/maps/dir/?api=1&destination=${q(a)}`;
export const seeHouseUrl = (a: string) => `https://www.google.com/maps/search/?api=1&query=${q(a)}`;
export const zillowUrl = (a: string) => `https://www.zillow.com/homes/${q(a).replace(/%20/g, "-")}_rb/`;
export const telUrl = (p: string) => `tel:${p.replace(/[^0-9+]/g, "")}`;

export const jobCrew = (j: Pick<Job, "lead_id" | "crew_ids">) =>
  [j.lead_id, ...(j.crew_ids ?? [])].filter((x): x is string => !!x);

export const isLive = (j: Pick<Job, "status">) => j.status !== "canceled" && j.status !== "done";

/** We bring our truck on this upcoming job, and the rental isn't booked yet. */
export const needsTruck = (j: Pick<Job, "status" | "truck" | "truck_reserved_at">) => isLive(j) && j.truck === "ours" && !j.truck_reserved_at;

/** How many more people the job needs (0 if fully staffed). */
export const openSpots = (j: Job) => Math.max(0, (j.movers_needed || 2) - jobCrew(j).length);

/** "8 AM – about 11 AM" */
export function timeSpan(j: Pick<Job, "start_time" | "est_hours">) {
  const s = minutes(j.start_time);
  if (s == null) return "Time not set";
  const h = Number(j.est_hours) || 0;
  return h ? `${fmtTime(j.start_time)} – ${fmtMinutes(s + h * 60)}` : fmtTime(j.start_time);
}

/** People on this job who are also on an overlapping job the same day (allowing 30 min to drive). */
export function conflicts(j: Job, sameDay: Job[]) {
  if (j.status === "canceled") return [];
  const range = (x: Job) => {
    const s = minutes(x.start_time);
    if (s == null) return null;
    return [s, s + (Number(x.est_hours) || 2) * 60 + 30] as const;
  };
  const a = range(j);
  const mine = new Set(jobCrew(j));
  const out: { crewId: string; other: Job }[] = [];
  for (const o of sameDay) {
    if (o.id === j.id || o.job_date !== j.job_date || o.status === "canceled") continue;
    const b = range(o);
    const overlap = !a || !b ? true : a[0] < b[1] && b[0] < a[1];
    if (!overlap) continue;
    for (const id of jobCrew(o)) if (mine.has(id)) out.push({ crewId: id, other: o });
  }
  return out;
}

/**
 * Jobs a crew member can see: ones they're on, and for on-call crew only the day before to the
 * day after (none while on leave). The database already enforces this for crew logins; this
 * repeats it so the developer's "View as" preview shows exactly the same thing.
 */
export function visibleToCrew<T extends Pick<Job, "job_date" | "lead_id" | "crew_ids">>(
  jobs: T[],
  me: { id: string; employment?: string },
  today: string,
): T[] {
  if (me.employment === "leave") return [];
  const d = new Date(today + "T00:00:00Z");
  const shift = (n: number) => new Date(d.getTime() + n * 86_400_000).toISOString().slice(0, 10);
  return jobs.filter(
    (j) =>
      (j.lead_id === me.id || j.crew_ids.includes(me.id)) &&
      (me.employment !== "on_call" || (j.job_date >= shift(-1) && j.job_date <= shift(1))),
  );
}
