"use client";

import { useState, useTransition } from "react";
import { meetAtSite, setJobMeet } from "@/app/jobs/meet-actions";
import { NavigateLink } from "./NavigateLink";
import type { DriveOption } from "@/lib/meet";

export type MeetInfo = {
  jobId: string;
  at: "shop" | "site";
  /** "8:10 AM" at the shop, or the job start at the site. */
  time: string;
  /** The job's start time ("9 AM"). */
  start: string;
  leave: string;
  driveText: string;
  /** Others on this job who are meeting at the site instead (first names). */
  atSite: string[];
  /** The viewer is on this job: shows "I'll meet at the site". */
  onJob: boolean;
  meAtSite: boolean;
  /** Zach (any time), or the job's crew lead (until the cutoff): can switch the whole job. */
  canChangeAll: boolean;
  /** Past 8 PM the night before (crew can't change any more; Zach can). */
  locked: boolean;
  /** At the job this many minutes before the start ("8:55 AM"). */
  arriveBy: string;
  early: number;
  /** The viewer's own "leave home by" (from their home address), and how it was worked out. */
  homeLeave: string;
  homeDriveText: string;
  /** On the job but no home address in My info yet. */
  needsHome: boolean;
  /** Where the viewer drives first (Zach's shop, or the pickup when meeting at the site), and their home address. */
  navTo: string;
  navLabel: string;
  homeAddress: string;
  /** "Your drive": from home to the shop (when the job meets there) and from home to the job. */
  shopOption: DriveOption | null;
  siteOption: DriveOption | null;
};

/** Where and when the crew meets. One line, one button. */
export function MeetUp(m: MeetInfo) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError("");
      const r = await fn();
      if (r.error) setError(r.error);
    });

  const mine = m.onJob && m.at === "shop" && m.meAtSite;
  const headline =
    m.at === "site"
      ? `Meet at the job site${m.arriveBy ? ` · ${m.arriveBy}` : ""}`
      : mine
        ? `You meet at the site${m.arriveBy ? ` · ${m.arriveBy}` : ""}`
        : `Meet at the shop${m.time ? ` · ${m.time}` : ""}`;
  const sub =
    m.at === "site" || mine
      ? `${mine ? "Own car. " : "Everyone drives to the pickup address. "}Be there ${m.early} minutes before the ${m.start} start.`
      : [m.driveText, m.leave && `truck leaves ${m.leave}`, m.arriveBy && `at the job ${m.arriveBy}`].filter(Boolean).join(" · ");

  const small = "press h-10 rounded-xl px-3 text-sm font-semibold disabled:opacity-60";

  return (
    <div className="flex flex-col gap-2 rounded-xl bg-bg p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-ink">{headline}</p>
          {sub && <p className="text-sm text-muted">{sub}</p>}
          {m.needsHome && (
            <p className="mt-1 text-sm text-muted">
              <a href="/my-info" className="font-semibold text-primary">
                Add your home address
              </a>{" "}
              to see what time to leave home.
            </p>
          )}
          {m.at === "shop" && m.atSite.length > 0 && (
            <p className="text-sm text-muted">
              At the site instead: <span className="font-medium text-ink">{m.atSite.join(", ")}</span>
            </p>
          )}
        </div>
      </div>

      {/* The viewer's own drive: straight to their meeting point, turn-by-turn from where they are (home in the morning). */}
      {m.onJob && m.navTo && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <NavigateLink address={m.navTo} className="press flex h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-white dark:text-navy">
            {m.navLabel}
          </NavigateLink>
          {m.homeAddress && (
            <NavigateLink address={m.navTo} from={m.homeAddress} className="text-sm font-semibold text-primary">
              See the route from home
            </NavigateLink>
          )}
        </div>
      )}

      {/* "Your drive": both ways to get there from home, side by side; the one they're on is highlighted. Tap the other to switch. */}
      {m.onJob && (m.shopOption || m.siteOption) && (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Your drive</p>
          <div className={`grid gap-2 ${m.at === "shop" ? "grid-cols-2" : "grid-cols-1"}`}>
            {m.at === "shop" && (
              <DriveCard
                title="🏪 Meet at the shop"
                to="shop"
                opt={m.shopOption}
                on={!m.meAtSite}
                disabled={pending || m.locked || !m.meAtSite}
                onPick={() => run(() => meetAtSite(m.jobId, false))}
              />
            )}
            <DriveCard
              title={m.at === "shop" ? "🚗 Drive myself to the job" : "🚗 Drive to the job"}
              to="job"
              opt={m.siteOption}
              on={m.at === "site" || m.meAtSite}
              disabled={pending || m.locked || m.at === "site" || m.meAtSite}
              onPick={() => run(() => meetAtSite(m.jobId, true))}
            />
          </div>
          <p className="text-[11px] text-muted">
            {m.shopOption?.google || m.siteOption?.google ? "Drive times from your home address, by Google Maps with traffic." : "Drive times from your home address (estimates)."}
            {m.at === "shop" && !m.locked ? " Tap the other box to switch." : ""}
          </p>
        </div>
      )}

      {/* No home address yet: still let them pick */}
      {m.onJob && m.at === "shop" && !m.locked && !m.shopOption && !m.siteOption && (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => meetAtSite(m.jobId, !m.meAtSite))}
          className={`${small} self-start border border-line bg-card text-ink`}
        >
          {m.meAtSite ? "Meet at the shop instead" : "Drive myself to the job"}
        </button>
      )}

      {/* Zach or the lead: switch everyone */}
      {m.canChangeAll && (
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted">Everyone meets:</span>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-card p-1">
            {(
              [
                ["shop", "Shop"],
                ["site", "Site"],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                type="button"
                disabled={pending || m.at === k}
                onClick={() => run(() => setJobMeet(m.jobId, k))}
                aria-pressed={m.at === k}
                className={`press h-8 rounded-lg px-3 text-[13px] font-semibold ${m.at === k ? "bg-primary text-white dark:text-navy" : "text-muted"}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      )}

      {m.onJob && m.locked && <p className="text-xs text-muted">After 8 PM the night before, call or text Zach to change where you meet.</p>}
      {error && <p role="alert" className="rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}
    </div>
  );
}

/** One way to get there: drive time from home, when to be there, when to leave home. */
function DriveCard({ title, to, opt, on, disabled, onPick }: { title: string; to: "shop" | "job"; opt: DriveOption | null; on: boolean; disabled: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled}
      aria-pressed={on}
      className={`press flex flex-col gap-0.5 rounded-xl border-2 p-2.5 text-left disabled:cursor-default ${on ? "border-primary bg-card" : "border-line bg-bg opacity-80"}`}
    >
      <span className="text-[13px] font-semibold text-ink">{title}</span>
      {opt ? (
        <>
          <span className="text-xs tabular-nums text-muted">
            Home → {to}: <b className="text-ink">{opt.driveMin} min</b>
          </span>
          <span className="text-xs tabular-nums text-muted">
            Be at the {to} by <b className="text-ink">{opt.by}</b>
          </span>
          <span className={`mt-0.5 text-sm font-bold tabular-nums ${on ? "text-primary" : "text-ink"}`}>Leave home by {opt.leave}</span>
        </>
      ) : (
        <span className="text-xs text-muted">Drive time not available</span>
      )}
      {on && <span className="mt-0.5 text-[11px] font-semibold text-primary">✓ Your plan</span>}
    </button>
  );
}
