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
 * Owner: rough miles and drive times from the shop (Zach's address) to the pickup, between the two
 * addresses, and from the drop-off back to the shop. Uses the free US Census map lookup and a
 * straight line x 1.25 for roads, so it's an estimate until Google Maps is set up.
 */
export async function estimateTrip(pickup: string, dropoff: string, date?: string, start?: string, hours = 0): Promise<TripEstimate> {
  const { supabase, me } = await requireMember();
  if (me?.role !== "owner") return { error: "Only the owner can do this." };
  if (!pickup.trim()) return { error: "Type the pickup address first." };
  const { shop_address } = await getMeetSettings(supabase);
  if (!shop_address) return { error: "Add the shop address first (☰ → Prices → Meeting at the shop)." };

  // Google Maps: real road miles and drive times, with traffic for the move's day and time when it's known.
  if (googleReady()) {
    const t0 = date && /^\d{4}-\d{2}-\d{2}$/.test(date) && start ? stocktonMoment(date, start).getTime() : null;
    const at = (offsetMin: number) => (t0 ? new Date(t0 + offsetMin * 60_000).toISOString() : undefined);
    const dayHours = Math.max(hours || 3, 1);
    const end = dropoff.trim() || pickup;
    const [out, mid, back] = await Promise.all([
      driveRoute(shop_address, pickup, at(-60)), // leave the shop about an hour before the start
      dropoff.trim() ? driveRoute(pickup, dropoff, at((dayHours * 60) / 2)) : Promise.resolve(null), // the drive in the middle of the day
      driveRoute(end, shop_address, at(dayHours * 60)), // home after the last item is unloaded
    ]);
    if (out && back && (mid || !dropoff.trim())) {
      return {
        miles_out: out.miles,
        miles_between: mid?.miles ?? 0,
        miles_back: back.miles,
        drive_out: out.min,
        drive_back: back.min,
        google: true,
        traffic: out.traffic,
      };
    }
    // Google didn't find an address or didn't answer: fall back to the free estimate below.
  }

  const [shop, a, b] = await Promise.all([within(geocode(shop_address)), within(geocode(pickup)), dropoff.trim() ? within(geocode(dropoff)) : Promise.resolve(null)]);
  if (!shop) return { error: "Couldn't find the shop address on the map." };
  if (!a) return { error: "Couldn't find the pickup address on the map. Check it has a street, city and state." };
  const road = (x: { lat: number; lon: number }, y: { lat: number; lon: number }) => Math.round(milesBetween(x, y) * ROAD_FACTOR);

  const end = b ?? a; // no drop-off address yet: assume the day ends at the pickup
  if (dropoff.trim() && !b) return { error: "Couldn't find the drop-off address on the map. Check it has a street, city and state." };
  const miles_out = road(shop, a);
  const miles_between = b ? road(a, b) : 0;
  const miles_back = road(end, shop);
  return {
    miles_out,
    miles_between,
    miles_back,
    drive_out: miles_out < 1 ? 0 : milesToMinutes(miles_out),
    drive_back: miles_back < 1 ? 0 : milesToMinutes(miles_back),
  };
}
