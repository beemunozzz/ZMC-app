"use client";

import { useRef, useState, useTransition } from "react";
import { lookupHouse } from "@/app/house-actions";
import {
  HOUSE_FIELDS,
  hasStairs,
  houseFieldsFor,
  isHome,
  type House,
} from "@/lib/jobs";

const input =
  "h-12 w-full min-w-0 rounded-xl border border-line bg-bg px-3 text-base text-ink outline-none focus:border-primary";
const label = "flex min-w-0 flex-col gap-1 text-sm font-medium text-ink";

/**
 * The detail boxes for one address. Field names: `${prefix}_type`, `${prefix}_beds`, ...
 * The boxes follow the type: a home (beds, baths...), a storage unit (unit size, how full...),
 * an office (floor, elevator, loading dock...) or assisted living (room, floor, elevator).
 */
export function HouseFields({
  prefix,
  house,
  onStairs,
}: {
  prefix: string;
  house: House;
  onStairs?: (stairs: boolean) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [type, setType] = useState(house.type ?? "");
  const [gated, setGated] = useState(house.gated ?? "");
  const fields = houseFieldsFor(type, gated);
  // Read the boxes back and say whether this address has stairs (for the "3rd mover" tip).
  const report = () => {
    if (!onStairs) return;
    const form = box.current?.closest("form");
    const h: House = {};
    for (const f of HOUSE_FIELDS) {
      const el = form?.elements.namedItem(`${prefix}_${f.key}`) as
        | HTMLInputElement
        | HTMLSelectElement
        | null;
      if (el?.value) h[f.key] = el.value;
    }
    onStairs(hasStairs(h));
  };
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();

  // Look up the address typed above (`${prefix}_address`) and fill in the boxes. "Gated" is left as is.
  const lookup = () =>
    start(async () => {
      setMsg({});
      const form = box.current?.closest("form");
      const addr =
        (
          form?.elements.namedItem(
            `${prefix}_address`,
          ) as HTMLInputElement | null
        )?.value ?? "";
      const r = await lookupHouse(addr);
      if (r.error) return setMsg({ error: r.error });
      if (r.notFound || !r.house)
        return setMsg({
          error:
            "No match for that address. Check the spelling, or fill in the details by hand.",
        });
      let filled = 0;
      if (r.house.type) setType(r.house.type);
      for (const f of houseFieldsFor(r.house.type || type)) {
        const v = r.house[f.key];
        const el = form?.elements.namedItem(`${prefix}_${f.key}`) as
          | HTMLInputElement
          | HTMLSelectElement
          | null;
        if (!el || !v) continue;
        el.value = v;
        filled++;
      }
      setTimeout(report, 0);
      setMsg({
        ok: `Filled in ${filled} detail${filled === 1 ? "" : "s"}${r.cached ? " (looked up before, free)" : r.left != null ? ` · ${r.left} free lookup${r.left === 1 ? "" : "s"} left this month` : ""}. Check them, and set Gated.`,
      });
    });

  return (
    <div ref={box} className="flex flex-col gap-2" onChange={report}>
      {isHome(type) && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={lookup}
            disabled={pending}
            className="press h-10 rounded-xl border border-primary/40 bg-primary/10 px-3 text-sm font-semibold text-primary disabled:opacity-60"
          >
            {pending ? "Looking up…" : "🏠 Look up house details"}
          </button>
          {msg.ok && <span className="text-xs text-ok">✓ {msg.ok}</span>}
          {msg.error && (
            <span role="alert" className="text-xs text-bad">
              {msg.error}
            </span>
          )}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {fields.map((f) => (
          <label key={f.key} className={label}>
            {f.label}
            {f.options ? (
              <select
                name={`${prefix}_${f.key}`}
                className={input}
                {...(f.key === "type"
                  ? { value: type, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => setType(e.target.value) }
                  : f.key === "gated"
                    ? { value: gated, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => setGated(e.target.value) }
                    : { defaultValue: house[f.key] ?? "" })}
              >
                <option value="">?</option>
                {f.options.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ) : (
              <input
                name={`${prefix}_${f.key}`}
                defaultValue={house[f.key] ?? ""}
                inputMode={f.mode}
                placeholder={f.placeholder}
                className={input}
                autoComplete="off"
              />
            )}
          </label>
        ))}
      </div>
    </div>
  );
}
