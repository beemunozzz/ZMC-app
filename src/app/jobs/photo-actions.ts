"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/crew";
import { notify } from "@/lib/push";
import { BUCKET, type PhotoKind } from "@/lib/photos";

const UUID = /^[0-9a-f-]{36}$/i;
const KINDS: PhotoKind[] = ["items", "prejob", "before", "damage", "after"];

/** After the phone uploads the file: save the photo on the job. A damage photo tells Zach right away. */
export async function addJobPhoto(jobId: string, path: string, kind: string, note: string): Promise<{ error?: string }> {
  const { supabase, me, previewing } = await requireMember();
  if (!me) return { error: "Your account isn't active." };
  if (previewing) return { error: "Not available while previewing." };
  if (!UUID.test(jobId) || !path.startsWith(`${jobId}/`) || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/i.test(path)) return { error: "Couldn't save that photo." };
  const k = KINDS.includes(kind as PhotoKind) ? (kind as PhotoKind) : "items";
  const n = note.trim().slice(0, 300);
  if (k === "damage" && !n) return { error: "Add a short note about the damage." };
  const { error } = await supabase.from("job_photos").insert({ job_id: jobId, crew_id: me.id, kind: k, note: n, path });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]); // don't leave a file nobody can see
    return { error: `Couldn't save the photo: ${error.message}` };
  }
  if (k === "damage" && me.role !== "owner") {
    const { data: job } = await supabase.from("jobs").select("customer_name").eq("id", jobId).maybeSingle();
    await notify(supabase, { owners: true }, { title: "Damage photo", body: `${me.full_name} · ${job?.customer_name ?? "a job"}: ${n}`, url: `/jobs/${jobId}#photos`, tag: `damage-${jobId}` });
  }
  revalidatePath(`/jobs/${jobId}`);
  return {};
}

/** Remove a photo. Zach can remove any; crew only their own, and never a damage photo (the database checks too). */
export async function removeJobPhoto(id: string): Promise<{ error?: string }> {
  const { supabase, me, previewing } = await requireMember();
  if (!me || previewing || !UUID.test(id)) return { error: "Not allowed." };
  const { data: removed, error } = await supabase.from("job_photos").delete().eq("id", id).select("job_id, path");
  if (error || !removed?.length) return { error: "You can't remove this photo." };
  const { job_id, path } = removed[0] as { job_id: string; path: string };
  await supabase.storage.from(BUCKET).remove([path]);
  revalidatePath(`/jobs/${job_id}`);
  return {};
}
