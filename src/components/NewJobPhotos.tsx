"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { BUCKET } from "@/lib/photos";

type Picked = { path: string; url: string; kind: "items" | "prejob"; note: string };

/**
 * Photos while booking a NEW job (e.g. pictures the customer texted Zach).
 * They upload right away into the new job's folder; the job is saved with them when Zach taps Save.
 */
export function NewJobPhotos({ jobId }: { jobId: string }) {
  const file = useRef<HTMLInputElement>(null);
  const [list, setList] = useState<Picked[]>([]);
  const [kind, setKind] = useState<Picked["kind"]>("items");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<{ busy?: string; error?: string }>({});

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const pick = Array.from(files).slice(0, 20 - list.length);
    const supabase = createClient();
    for (let i = 0; i < pick.length; i++) {
      setStatus({ busy: `Uploading ${i + 1} of ${pick.length}…` });
      try {
        const blob = await shrinkPhoto(pick[i]);
        const path = `${jobId}/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg" });
        if (error) throw new Error(error.message);
        setList((l) => [...l, { path, url: URL.createObjectURL(blob), kind, note: note.trim() }]);
      } catch (e) {
        setStatus({ error: `Photo ${i + 1} didn't upload${e instanceof Error && e.message !== "shrink" ? ` (${e.message})` : ""}. Try again.` });
        if (file.current) file.current.value = "";
        return;
      }
    }
    if (file.current) file.current.value = "";
    setNote("");
    setStatus({});
  }

  function remove(p: Picked) {
    setList((l) => l.filter((x) => x.path !== p.path));
    createClient().storage.from(BUCKET).remove([p.path]);
  }

  const busy = !!status.busy;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium text-ink">
        Photos <span className="font-normal text-muted">(e.g. pictures the customer sent of their items)</span>
      </p>
      {list.map((p) => (
        <span key={p.path} className="hidden">
          <input type="hidden" name="photo_path" value={p.path} />
          <input type="hidden" name="photo_kind" value={p.kind} />
          <input type="hidden" name="photo_note" value={p.note} />
        </span>
      ))}
      {list.length > 0 && (
        <ul className="grid grid-cols-4 gap-2">
          {list.map((p) => (
            <li key={p.path} className="relative aspect-square overflow-hidden rounded-xl bg-bg">
              {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the photo just picked */}
              <img src={p.url} alt="" className="h-full w-full object-cover" />
              {p.kind === "prejob" && <span className="absolute left-1 top-1 rounded bg-tape px-1 text-[10px] font-semibold text-navy">Pre-job</span>}
              <button
                type="button"
                onClick={() => remove(p)}
                aria-label="Remove this photo"
                className="press absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-sm text-white"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-bg p-1" role="radiogroup" aria-label="What kind of photo">
        {(
          [
            ["items", "Items"],
            ["prejob", "Pre-job"],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={`press h-9 rounded-lg text-[13px] font-semibold ${kind === k ? "bg-card text-ink shadow-sm" : "text-muted"}`}
          >
            {l}
          </button>
        ))}
      </div>
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={300}
        placeholder="Note, e.g. Massage chair, about 300 lb (optional)"
        className="h-11 w-full min-w-0 rounded-xl border border-line bg-bg px-3 text-base text-ink outline-none focus:border-primary"
      />
      <label className={`press flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line font-semibold ${busy ? "pointer-events-none text-muted" : "bg-bg text-primary"}`}>
        📷 {status.busy ?? "Add photos"}
        <input ref={file} type="file" accept="image/*" multiple className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files)} />
      </label>
      {status.error && <p className="text-sm text-bad">{status.error}</p>}
    </div>
  );
}
