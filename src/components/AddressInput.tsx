"use client";

import { useEffect, useId, useRef, useState } from "react";
import { suggest } from "@/app/address-actions";

/**
 * An address box with Google suggestions under it while typing (once Google Maps is set up; until then it's
 * a normal box). Same `name` as before, so forms don't change.
 */
export function AddressInput({
  name,
  defaultValue,
  placeholder,
  className,
  onPick,
  autoComplete = "off",
}: {
  name: string;
  defaultValue?: string;
  placeholder?: string;
  className?: string;
  onPick?: (address: string) => void;
  autoComplete?: string;
}) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [list, setList] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const listId = useId();
  const session = useRef("");
  const last = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const onType = (v: string) => {
    setValue(v);
    if (timer.current) clearTimeout(timer.current);
    if (v.trim().length < 4) {
      setList([]);
      return;
    }
    // One "session" per address typed (Google bills suggestions + the pick together).
    if (!session.current) session.current = crypto.randomUUID();
    timer.current = setTimeout(async () => {
      last.current = v;
      const s = await suggest(v, session.current);
      if (last.current === v) {
        setList(s);
        setOpen(s.length > 0);
      }
    }, 300);
  };

  const pick = (a: string) => {
    setValue(a);
    setList([]);
    setOpen(false);
    session.current = "";
    onPick?.(a);
  };

  return (
    <div className="relative">
      <input
        name={name}
        value={value}
        onChange={(e) => onType(e.target.value)}
        onFocus={() => list.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className={className}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
      />
      {open && list.length > 0 && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-line bg-card shadow-lg">
          {list.map((a) => (
            <li key={a} role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(a)}
                className="block w-full px-3 py-2.5 text-left text-[15px] text-ink hover:bg-bg"
              >
                {a}
              </button>
            </li>
          ))}
          <li className="px-3 py-1 text-right text-[10px] text-muted">Suggestions by Google</li>
        </ul>
      )}
    </div>
  );
}
