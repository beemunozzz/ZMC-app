// Google Maps Platform: address suggestions (Places API New) and drive times with traffic (Routes API).
// Server only. The key (GOOGLE_MAPS_KEY in Vercel) never goes to phones. Everything falls back to the
// free estimates when the key isn't set or Google doesn't answer.
import { cacheLife } from "next/cache";
import { ZMC_TZ } from "./dates";

export const googleReady = () => !!process.env.GOOGLE_MAPS_KEY?.trim();
const key = () => (process.env.GOOGLE_MAPS_KEY ?? "").trim();

/** Address suggestions for what's typed so far, near Stockton. Empty when Google isn't set up. */
export async function suggestAddresses(input: string, session: string): Promise<string[]> {
  if (!googleReady() || input.trim().length < 4) return [];
  try {
    const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key() },
      body: JSON.stringify({
        input: input.trim().slice(0, 200),
        includedRegionCodes: ["us"],
        // Favor the Central Valley and the Bay Area (about 150 km around Stockton).
        locationBias: { circle: { center: { latitude: 37.9577, longitude: -121.2908 }, radius: 50000 } },
        sessionToken: session.slice(0, 64) || undefined,
      }),
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error(`[google] address suggestions refused (${res.status}): ${(await res.text()).slice(0, 300)}`);
      return [];
    }
    const data = (await res.json()) as { suggestions?: { placePrediction?: { text?: { text?: string } } }[] };
    return (data.suggestions ?? [])
      .map((s) => (s.placePrediction?.text?.text ?? "").replace(/, USA$/, ""))
      .filter(Boolean)
      .slice(0, 5);
  } catch {
    return [];
  }
}

/** "2026-12-12" + "08:00" in Stockton time -> that moment (handles daylight saving). */
export function stocktonMoment(date: string, hhmm: string): Date {
  const guess = new Date(`${date}T${hhmm.slice(0, 5)}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: ZMC_TZ, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    .formatToParts(guess)
    .reduce<Record<string, string>>((o, p) => ((o[p.type] = p.value), o), {});
  const shown = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute);
  return new Date(guess.getTime() + (guess.getTime() - shown));
}

export type Route = { min: number; miles: number; traffic: boolean };

/**
 * Drive time between two addresses. With `leaveAt` in the future, Google uses its traffic history for
 * that day and time (e.g. Oakland to Stockton at 3 PM on a weekday). Saved for a few hours.
 */
export async function driveRoute(from: string, to: string, leaveAt?: string): Promise<Route | null> {
  "use cache";
  cacheLife("hours");
  if (!googleReady() || !from.trim() || !to.trim()) return null;
  const when = leaveAt && Date.parse(leaveAt) > Date.now() + 60_000 ? leaveAt : undefined;
  try {
    const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key(), "X-Goog-FieldMask": "routes.duration,routes.distanceMeters" },
      body: JSON.stringify({
        origin: { address: from.trim() },
        destination: { address: to.trim() },
        travelMode: "DRIVE",
        routingPreference: when ? "TRAFFIC_AWARE" : "TRAFFIC_UNAWARE",
        ...(when ? { departureTime: when } : {}),
        units: "IMPERIAL",
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.error(`[google] drive time refused (${res.status}): ${(await res.text()).slice(0, 300)}`);
      return null;
    }
    const data = (await res.json()) as { routes?: { duration?: string; distanceMeters?: number }[] };
    const r = data.routes?.[0];
    if (!r?.duration) return null;
    const sec = Number(r.duration.replace("s", ""));
    return { min: Math.max(1, Math.ceil(sec / 60 / 5) * 5), miles: Math.round((r.distanceMeters ?? 0) / 1609.34), traffic: !!when };
  } catch {
    return null;
  }
}
