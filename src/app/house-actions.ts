"use server";

import { requireMember } from "@/lib/crew";
import type { House } from "@/lib/jobs";

export type LookupResult = { house?: House; cached?: boolean; left?: number; error?: string; notFound?: boolean };

const keyOf = (a: string) => a.toLowerCase().replace(/[.,#]/g, " ").replace(/\s+/g, " ").trim();

// RentCast's property types -> ours.
const TYPE: Record<string, string> = {
  "single family": "House",
  condo: "Condo",
  townhouse: "Townhouse",
  manufactured: "Mobile home",
  "multi-family": "Duplex",
  apartment: "Apartment",
};

type RcProperty = {
  propertyType?: string;
  bedrooms?: number;
  bathrooms?: number;
  squareFootage?: number;
  yearBuilt?: number;
  features?: { floorCount?: number; garage?: boolean; garageSpaces?: number };
};

function toHouse(p: RcProperty): House {
  const s = (n: number | undefined | null) => (n == null || !Number.isFinite(n) ? "" : String(n));
  const f = p.features ?? {};
  return {
    type: TYPE[(p.propertyType ?? "").toLowerCase()] ?? "",
    stories: f.floorCount ? String(Math.min(3, Math.max(1, Math.round(f.floorCount)))) : "",
    beds: s(p.bedrooms),
    baths: s(p.bathrooms),
    sqft: s(p.squareFootage),
    garage: f.garageSpaces != null ? String(f.garageSpaces) : f.garage === false ? "0" : "",
    built: s(p.yearBuilt),
  };
}

/**
 * Zach: house details for an address from RentCast (beds, baths, sq ft, stories, garage, year built).
 * Saved results are reused for free. New lookups stop at the monthly limit (☰ → Prices), so the free plan is never exceeded.
 */
export async function lookupHouse(address: string): Promise<LookupResult> {
  const { supabase, me, previewing } = await requireMember();
  if (me?.role !== "owner") return { error: "Only Zach can look up house details." };
  const clean = address.trim().slice(0, 300);
  if (clean.length < 8 || !/\d/.test(clean)) return { error: "Type the full street address first (number, street, city)." };
  const key = keyOf(clean);

  const { data: hit } = await supabase.from("house_cache").select("house").eq("address_key", key).maybeSingle();
  if (hit) return hit.house ? { house: hit.house as House, cached: true } : { notFound: true, cached: true };

  const apiKey = (process.env.RENTCAST_API_KEY ?? "").trim().replace(/^["']|["']$/g, "");
  if (!apiKey) return { error: "House lookups aren't set up yet (the RentCast key isn't in Vercel)." };
  if (previewing) return { error: "Not available while previewing." };

  const monthStart = new Date().toISOString().slice(0, 8) + "01T00:00:00Z";
  const [{ count }, { data: s }] = await Promise.all([
    supabase.from("house_cache").select("address_key", { count: "exact", head: true }).gte("fetched_at", monthStart),
    supabase.from("settings").select("rentcast_monthly_limit").eq("id", 1).maybeSingle(),
  ]);
  const limit = Number(s?.rentcast_monthly_limit ?? 45);
  const used = count ?? 0;
  if (used >= limit) return { error: `This month's ${limit} free house lookups are used up. Fill in the details by hand, or raise the limit in ☰ → Prices.` };

  let props: RcProperty[] = [];
  try {
    const res = await fetch(`https://api.rentcast.io/v1/properties?address=${encodeURIComponent(clean)}`, {
      headers: { "X-Api-Key": apiKey, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 403) {
      // RentCast says why (bad key, plan not active, ...). Never includes the key itself.
      const why = await res.text().then((b) => {
        try {
          const j = JSON.parse(b) as { message?: string; error?: string };
          return j.message || j.error || "";
        } catch {
          return b.slice(0, 200);
        }
      });
      return { error: `RentCast didn't accept the key (${res.status}${why ? `: ${why}` : ""}). Check RENTCAST_API_KEY in Vercel, and that the RentCast plan is active.` };
    }
    if (res.status === 429) return { error: "RentCast says too many lookups right now. Try again in a minute." };
    if (res.status === 404) props = [];
    else if (!res.ok) return { error: `RentCast didn't answer (${res.status}). Fill in the details by hand.` };
    else props = (await res.json()) as RcProperty[];
  } catch {
    return { error: "RentCast took too long to answer. Try again, or fill in the details by hand." };
  }

  const house = props.length ? toHouse(props[0]) : null;
  // Save it either way (a "no match" counts as a lookup too), so the same address is never paid for twice.
  await supabase.from("house_cache").upsert({ address_key: key, address: clean, house, fetched_at: new Date().toISOString() }, { onConflict: "address_key" });
  return house ? { house, left: Math.max(0, limit - used - 1) } : { notFound: true, left: Math.max(0, limit - used - 1) };
}
