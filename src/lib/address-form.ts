// Reading the address boxes from the job and quote forms (server side). One place, so jobs and quotes match.
import { MAX_STOPS, houseFieldsFor, type House, type Stop } from "./jobs";

const text = (form: FormData, key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);

/** The detail boxes for one address (`${prefix}_type`, `${prefix}_beds`, ...). Only the boxes that fit its type are kept. */
export function readHouse(form: FormData, prefix: string): House {
  const h: House = {};
  for (const f of houseFieldsFor(text(form, `${prefix}_type`, 40), text(form, `${prefix}_gated`, 5))) {
    const v = text(form, `${prefix}_${f.key}`, 40);
    if (v) h[f.key] = v;
  }
  return h;
}

/** The stops between the first pickup and the final drop-off, in order (`stop0_address`, `stop0_kind`, ...). Blank ones are skipped. */
export function readStops(form: FormData): Stop[] {
  const n = Math.min(MAX_STOPS, Math.max(0, Number(text(form, "stop_count", 2)) || 0));
  const out: Stop[] = [];
  for (let i = 0; i < n; i++) {
    const address = text(form, `stop${i}_address`, 300);
    if (!address) continue;
    out.push({ kind: text(form, `stop${i}_kind`, 10) === "pickup" ? "pickup" : "dropoff", address, house: readHouse(form, `stop${i}`) });
  }
  return out;
}
