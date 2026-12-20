// The "Where" list on the customer's estimate and invoice (web page and PDF): pickup, stops in between, drop-off.
// Customer-safe: only addresses and the one-line property description (never gate codes or our notes).
import { houseLine, type House, type Stop } from "./jobs";

export type CustomerStop = { kind: "pickup" | "dropoff"; address: string; house: string };

/** For the frozen customer snapshot. */
export const customerStops = (stops: Stop[] | null | undefined): CustomerStop[] =>
  (stops ?? []).filter((s) => s?.address?.trim()).map((s) => ({ kind: s.kind, address: s.address, house: houseLine(s.house as House) }));

/** Every stop with its tag ("PICKUP", "STOP 2 · DROP-OFF", "FINAL DROP-OFF"). */
export function customerRoute(v: { pickup_address: string; pickup_house: string; dropoff_address: string; dropoff_house: string; stops?: CustomerStop[] }, blank: string) {
  const mid = v.stops ?? [];
  const list: { tag: string; address: string; house: string; fill: boolean }[] = [{ tag: "PICKUP", address: v.pickup_address || blank, house: v.pickup_house, fill: true }];
  mid.forEach((s, i) => list.push({ tag: `STOP ${i + 2} · ${s.kind === "pickup" ? "PICKUP" : "DROP-OFF"}`, address: s.address, house: s.house, fill: s.kind === "pickup" }));
  if (v.dropoff_address) list.push({ tag: mid.length ? "FINAL DROP-OFF" : "DROP-OFF", address: v.dropoff_address, house: v.dropoff_house, fill: false });
  return list;
}
