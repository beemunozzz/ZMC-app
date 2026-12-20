"use server";

import { requireMember } from "@/lib/crew";
import { ROAD_FACTOR, getMeetSettings, milesBetween, milesToMinutes } from "@/lib/meet";
import { geocode } from "@/lib/weather";
import { driveRoute, googleReady, stocktonMoment } from "@/lib/google";

export type TripEstimate = {
  error?: string;
  miles_out?: number;
  miles_between?: number;
  miles_back?: number;
  drive_out?: number;
  drive_back?: number;
  /** Came from Google Maps (and with traffic for the move's day and time). */
  google?: boolean;
  traffic?: boolean;
};

const within = <T,>(p: Promise<T>, ms = 6000) => Promise.race([p.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);

/**
 * Owner: rough miles and drive times from the shop (Zach's address) to the pickup, between the
 * addresses (through any stops in between, in order), and from the drop-off back to the shop. Uses the free US Census map lookup and a
 * straight line x 1.25 for roads, so it's an estimate until Google Maps is set up.
 */
export async function estimateTrip(pickup: string, dropoff: string, date?: string, start?: string, hours = 0, via: string[] = []): Promise<TripEstimate> {
  const { supabase, me } = await requireMember();
  if (me?.role !== "owner") return { error: "Only the owner can do this." };
  if (!pickup.trim()) return { error: "Type the pickup address first." };
  const stops = via.map((s) => String(s ?? "").trim()).filter(Boolean).slice(0, 6);
  const { shop_address } = await getMeetSettings(supabase);
  if (!shop_address) return { error: "Add the shop address first (☰ → Prices → Meeting at the shop)." };

  // Google Maps: real road miles and drive times, with traffic for the move's day and time when it's known.
  if (googleReady()) {
    const t0 = date && /^\d{4}-\d{2}-\d{2}$/.test(date) && start ? stocktonMoment(date, start).getTime() : null;
    const at = (offsetMin: number) => (t0 ? new Date(t0 + offsetMin * 60_000).toISOString() : undefined);
    const dayHours = Math.max(hours || 3, 1);
    // The customer's addresses in order: pickup, the stops, the drop-off. Each leg is driven during the day.
    const chain = [pickup, ...stops, ...(dropoff.trim() ? [dropoff] : [])];
    const end = chain[chain.length - 1];
    const legs = chain.slice(1).map((to, i) => driveRoute(chain[i], to, at(((dayHours * 60) / chain.length) * (i + 1))));
    const [out, back, ...mids] = await Promise.all([
      driveRoute(shop_address, pickup, at(-60)), // leave the shop about an hour before the start
      driveRoute(end, shop_address, at(dayHours * 60)), // home after the last item is unloaded
      ...legs,
    ]);
    if (out && back && mids.every(Boolean)) {
      return {
        miles_out: out.miles,
        miles_between: mids.reduce((s, m) => s + (m?.miles ?? 0), 0),
        miles_back: back.miles,
        drive_out: out.min,
        drive_back: back.min,
        google: true,
        traffic: out.traffic,
      };
    }
    // Google didn't find an address or didn't answer: fall back to the free estimate below.
  }

  const [shop, a, b, ...mid] = await Promise.all([
    within(geocode(shop_address)),
    within(geocode(pickup)),
    dropoff.trim() ? within(geocode(dropoff)) : Promise.resolve(null),
    ...stops.map((s) => within(geocode(s))),
  ]);
  if (!shop) return { error: "Couldn't find the shop address on the map." };
  if (!a) return { error: "Couldn't find the pickup address on the map. Check it has a street, city and state." };
  const road = (x: { lat: number; lon: number }, y: { lat: number; lon: number }) => Math.round(milesBetween(x, y) * ROAD_FACTOR);

  if (dropoff.trim() && !b) return { error: "Couldn't find the drop-off address on the map. Check it has a street, city and state." };
  const miles_out = road(shop, a);
  const badStop = mid.findIndex((m) => !m);
  if (badStop >= 0) return { error: `Couldn't find stop ${badStop + 2} on the map. Check it has a street, city and state.` };
  const points = [a, ...(mid as { lat: number; lon: number }[]), ...(b ? [b] : [])];
  const miles_between = points.slice(1).reduce((s, p, i) => s + road(points[i], p), 0);
  const end = points[points.length - 1]; // no drop-off address yet: the day ends at the last stop
  const miles_back = road(end, shop);
  return {
    miles_out,
    miles_between,
    miles_back,
    drive_out: miles_out < 1 ? 0 : milesToMinutes(miles_out),
    drive_back: miles_back < 1 ? 0 : milesToMinutes(miles_back),
  };
}
