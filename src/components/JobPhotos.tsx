"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { addJobPhoto, removeJobPhoto } from "@/app/jobs/photo-actions";
import { BUCKET, PHOTO_KINDS, type JobPhoto, type PhotoKind } from "@/lib/photos";

const MAX_SIDE = 1600; // pixels: sharp on a phone, about 200–400 KB each

/** Shrink a photo on the phone before uploading (faster, and saves storage). Keeps the right way up. */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("shrink"))), "image/jpeg", 0.82));
}

const badge: Record<PhotoKind, string> = {
  items: "bg-primary text-white dark:text-navy",
  prejob: "bg-tape text-navy",
  before: "bg-ink/70 text-white",
  damage: "bg-bad-fill text-white",
  after: "bg-ok text-white dark:text-navy",
};

/**
 * Photos on a job: the customer's photos of their items, and the crew's before / damage / after photos.
 * Zach and the crew on the job can add and see them. Never shown to customers.
 */
export function JobPhotos({
  jobId,
  photos,
  meId,
  isOwner,
  canAdd,
}: {
  jobId: string;
  photos: JobPhoto[];
  meId: string;
  isOwner: boolean;
  canAdd: boolean;
}) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<PhotoKind>("items");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<{ busy?: string; error?: string; ok?: string }>({});
  const [open, setOpen] = useState<JobPhoto | null>(null);
  const [removing, startRemove] = useTransition();

  // Close the viewer with the Escape key on a computer.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    if (kind === "damage" && !note.trim()) {
      setStatus({ error: "Add a short note about the damage first." });
      return;
    }
    const list = Array.from(files).slice(0, 20);
    const supabase = createClient();
    let saved = 0;
    for (let i = 0; i < list.length; i++) {
      setStatus({ busy: `Uploading ${i + 1} of ${list.length}…` });
      try {
        const blob = await shrink(list[i]);
        const path = `${jobId}/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg" });
        if (error) throw new Error(error.message);
        const r = await addJobPhoto(jobId, path, kind, note);
        if (r.error) throw new Error(r.error);
        saved++;
      } catch (e) {
        setStatus({ error: `Photo ${i + 1} didn't upload${e instanceof Error && e.message !== "shrink" ? ` (${e.message})` : ""}. ${saved ? `${saved} saved. ` : ""}Try again.` });
        if (file.current) file.current.value = "";
        router.refresh();
        return;
      }
    }
    if (file.current) file.current.value = "";
    setNote("");
    setStatus({ ok: `✓ ${saved} photo${saved === 1 ? "" : "s"} added${kind === "damage" && !isOwner ? ". Zach was notified" : ""}.` });
    router.refresh();
  }

  const groups = PHOTO_KINDS.map((k) => ({ ...k, list: photos.filter((p) => p.kind === k.key) })).filter((g) => g.list.length);
  const canRemove = (p: JobPhoto) => isOwner || (p.crew_id === meId && p.kind !== "damage");
  const busy = !!status.busy;

  return (
    <section id="photos" className="flex scroll-mt-20 flex-col gap-3 rounded-2xl border border-line bg-card p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-extrabold uppercase text-ink">Photos</h2>
        <span className="text-sm text-muted tabular-nums">{photos.length ? `${photos.length} photo${photos.length === 1 ? "" : "s"}` : "None yet"}</span>
      </div>

      {groups.map((g) => (
        <div key={g.key} className="flex flex-col gap-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            {g.label} · {g.list.length}
          </p>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {g.list.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => setOpen(p)} className="press relative block aspect-square w-full overflow-hidden rounded-xl bg-bg" aria-label={`Open ${g.label.toLowerCase()} photo${p.note ? `: ${p.note}` : ""}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- private, short-lived photo links */}
                  <img src={p.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                  {p.note && <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1.5 py-0.5 text-left text-[11px] text-white">{p.note}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {canAdd && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <div className="grid grid-cols-5 gap-1 rounded-xl bg-bg p-1" role="radiogroup" aria-label="What kind of photo">
            {PHOTO_KINDS.map((k) => (
              <button
                key={k.key}
                type="button"
                role="radio"
                aria-checked={kind === k.key}
                onClick={() => setKind(k.key)}
                className={`press h-9 rounded-lg px-0.5 text-[12px] font-semibold ${kind === k.key ? (k.key === "damage" ? "bg-bad-fill text-white" : "bg-card text-ink shadow-sm") : "text-muted"}`}
              >
                {k.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted">{PHOTO_KINDS.find((k) => k.key === kind)?.hint}</p>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            placeholder={kind === "damage" ? "What's damaged? (required)" : kind === "items" ? "Note, e.g. Massage chair, about 300 lb (optional)" : "Note (optional)"}
            className="h-11 w-full min-w-0 rounded-xl border border-line bg-bg px-3 text-base text-ink outline-none focus:border-primary"
          />
          <label className={`press flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold ${busy ? "pointer-events-none bg-primary/50 text-white" : "bg-primary text-white dark:text-navy"}`}>
            📷 {status.busy ?? "Add photos"}
            <input ref={file} type="file" accept="image/*" multiple className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files)} />
          </label>
          {status.error && (
            <p role="alert" className="text-sm text-bad">
              {status.error}
            </p>
          )}
          {status.ok && <p className="text-sm text-ok">{status.ok}</p>}
        </div>
      )}

      {/* Full-screen viewer */}
      {open && (
        <div role="dialog" aria-modal="true" aria-label="Photo" className="fixed inset-0 z-50 flex flex-col bg-black/95" onClick={() => setOpen(null)}>
          <div className="flex items-center justify-between gap-3 p-3 text-white" onClick={(e) => e.stopPropagation()}>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge[open.kind]}`}>{PHOTO_KINDS.find((k) => k.key === open.kind)?.label}</span>
            <div className="flex items-center gap-2">
              {canRemove(open) && (
                <button
                  type="button"
                  disabled={removing}
                  onClick={() =>
                    startRemove(async () => {
                      if (!confirm("Remove this photo? This can't be undone.")) return;
                      const r = await removeJobPhoto(open.id);
                      if (r.error) return alert(r.error);
                      setOpen(null);
                      router.refresh();
                    })
                  }
                  className="press h-10 rounded-xl border border-white/30 px-3 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {removing ? "Removing…" : "Remove"}
                </button>
              )}
              <a href={open.url} target="_blank" rel="noopener" className="press flex h-10 items-center rounded-xl border border-white/30 px-3 text-sm font-semibold text-white">
                Full size
              </a>
              <button type="button" onClick={() => setOpen(null)} aria-label="Close" className="press h-10 w-10 rounded-xl bg-white/15 text-xl text-white">
                ×
              </button>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={open.url} alt={open.note || "Job photo"} className="max-h-full max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
          </div>
          {open.note && (
            <p className="p-4 text-center text-[15px] text-white" onClick={(e) => e.stopPropagation()}>
              {open.note}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
