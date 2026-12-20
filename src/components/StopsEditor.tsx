"use client";

import { useRef, useState } from "react";
import { AddressInput } from "./AddressInput";
import { HouseFields } from "./HouseFields";
import { MAX_STOPS, type Stop } from "@/lib/jobs";

const input = "h-12 w-full min-w-0 rounded-xl border border-line bg-bg px-3 text-base text-ink outline-none focus:border-primary";
const label = "flex min-w-0 flex-col gap-1 text-sm font-medium text-ink";
const section = "flex flex-col gap-3 rounded-2xl border border-line bg-card p-4";
const heading = "font-display text-lg font-extrabold uppercase text-ink";

type Row = Stop & { id: number };

/**
 * Stops between the first pickup and the final drop-off, e.g. a storage unit, then a relative's house.
 * Each stop: pickup or drop-off, its address, and the same property details as the other addresses.
 * Field names: stop_count, stop0_kind, stop0_address, stop0_type, ...
 */
export function StopsEditor({
  stops,
  onStairs,
  onCount,
}: {
  stops: Stop[];
  /** Stairs at a stop (for the "3rd mover" tip). Key: "s<id>". */
  onStairs: (key: string, stairs: boolean) => void;
  onCount?: (n: number) => void;
}) {
  const next = useRef(stops.length);
  const [rows, setRows] = useState<Row[]>(stops.map((s, i) => ({ ...s, id: i })));
  const update = (r: Row[]) => {
    setRows(r);
    onCount?.(r.length);
  };
  const setKind = (id: number, kind: Stop["kind"]) => setRows((r) => r.map((x) => (x.id === id ? { ...x, kind } : x)));
  const move = (i: number, by: -1 | 1) => {
    const r = [...rows];
    [r[i], r[i + by]] = [r[i + by], r[i]];
    setRows(r);
  };

  return (
    <>
      <input type="hidden" name="stop_count" value={rows.length} />
      {rows.map((s, i) => (
        <section key={s.id} className={section}>
          <div className="flex items-center justify-between gap-2">
            <h2 className={heading}>Stop {i + 2}</h2>
            <div className="flex items-center gap-1">
              {i > 0 && (
                <button type="button" onClick={() => move(i, -1)} aria-label="Move this stop up" className="press h-9 w-9 rounded-lg border border-line text-ink">
                  ↑
                </button>
              )}
              {i < rows.length - 1 && (
                <button type="button" onClick={() => move(i, 1)} aria-label="Move this stop down" className="press h-9 w-9 rounded-lg border border-line text-ink">
                  ↓
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onStairs(`s${s.id}`, false);
                  update(rows.filter((x) => x.id !== s.id));
                }}
                className="press h-9 rounded-lg border border-bad/40 px-3 text-sm font-semibold text-bad"
              >
                Remove
              </button>
            </div>
          </div>

          {/* Pickup or drop-off here */}
          <input type="hidden" name={`stop${i}_kind`} value={s.kind} />
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-bg p-1" role="radiogroup" aria-label="What happens at this stop">
            {(["pickup", "dropoff"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={s.kind === k}
                onClick={() => setKind(s.id, k)}
                className={`press h-10 rounded-lg text-sm font-semibold ${s.kind === k ? "bg-card text-ink shadow-sm" : "text-muted"}`}
              >
                {k === "pickup" ? "Pick up here" : "Drop off here"}
              </button>
            ))}
          </div>

          <label className={label}>
            Address
            <AddressInput name={`stop${i}_address`} defaultValue={s.address} placeholder="Street, city" className={input} />
          </label>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Property at this stop</p>
          <HouseFields prefix={`stop${i}`} house={s.house ?? {}} onStairs={(x) => onStairs(`s${s.id}`, x)} />
        </section>
      ))}

      {rows.length < MAX_STOPS && (
        <button
          type="button"
          onClick={() => update([...rows, { id: next.current++, kind: "dropoff", address: "", house: {} }])}
          className="press flex h-12 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line font-semibold text-primary"
        >
          + Add a stop
        </button>
      )}
    </>
  );
}
