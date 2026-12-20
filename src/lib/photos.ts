// Job photos (server). Files live in the private "job-photos" folder in Supabase Storage as <job id>/<photo id>.jpg.
// Only Zach and the crew on that job can see them (database rules, step 35). Never shown to customers.
export type PhotoKind = "items" | "prejob" | "before" | "damage" | "after";
export const PHOTO_KINDS: { key: PhotoKind; label: string; hint: string }[] = [
  { key: "items", label: "Items", hint: "Photos the customer sent of their things" },
  { key: "prejob", label: "Pre-job", hint: "Taken before move day, e.g. a walkthrough or estimate visit" },
  { key: "before", label: "Before", hint: "On move day, when the crew arrives, before we start" },
  { key: "damage", label: "Damage", hint: "Damage we found or caused (needs a note; tells Zach)" },
  { key: "after", label: "After", hint: "How we left it" },
];
export const BUCKET = "job-photos";

export type JobPhoto = { id: string; kind: PhotoKind; note: string; path: string; crew_id: string | null; created_at: string; url: string };

type Db = { from: (t: string) => any; storage?: any }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A job's photos, oldest first, each with a link that works for an hour. Empty when photos aren't available. */
export async function loadJobPhotos(supabase: Db, jobId: string): Promise<JobPhoto[]> {
  try {
    const { data } = await supabase.from("job_photos").select("id, kind, note, path, crew_id, created_at").eq("job_id", jobId).order("created_at");
    const rows = (data ?? []) as Omit<JobPhoto, "url">[];
    if (!rows.length || !supabase.storage) return [];
    const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrls(rows.map((r) => r.path), 3600);
    const url = new Map(((signed ?? []) as { path: string; signedUrl: string }[]).map((s) => [s.path, s.signedUrl]));
    return rows.map((r) => ({ ...r, url: url.get(r.path) ?? "" })).filter((r) => r.url);
  } catch {
    return [];
  }
}
