"use client";

import { useState } from "react";
import { markThanked } from "@/app/jobs/step-actions";
import { thankYouText } from "@/lib/texts";
import { TextLink } from "@/components/TextButtons";

/** After the job: one tap opens Messages with the thank-you + Google review text. Shows when it was already sent. */
export function ThankYouText({
  jobId,
  phone,
  customerName,
  senderName,
  reviewUrl,
  sentAt,
  isOwner,
}: {
  jobId: string;
  phone: string;
  customerName: string;
  senderName: string;
  reviewUrl: string;
  sentAt: string | null;
  isOwner: boolean;
}) {
  const [sent, setSent] = useState(!!sentAt);
  const body = thankYouText(customerName, senderName, reviewUrl);
  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4">
      <h2 className="font-display text-lg font-extrabold uppercase text-ink">Thank the customer</h2>
      <p className="text-sm text-muted">
        {sent ? "A thank-you was already sent for this job. You can send it again if needed." : "When the job is done: opens Messages with a thank-you and the Google review link. Check it, then tap Send."}
      </p>
      <TextLink
        phone={phone}
        body={body}
        label={sent ? "Thank-you sent" : "Text thank you + review link"}
        done={sent}
        primary={!sent}
        onTap={() => {
          setSent(true);
          markThanked(jobId);
        }}
      />
      <details className="rounded-xl bg-bg px-3 py-2 text-sm">
        <summary className="cursor-pointer font-semibold text-primary">See the text</summary>
        <p className="mt-2 whitespace-pre-wrap text-ink">{body}</p>
      </details>
      {!reviewUrl && (
        <p className="text-xs text-warn">
          {isOwner ? "Add your Google review link in ☰ → Prices so it goes in this text." : "Zach hasn't added the Google review link yet, so the text goes without it."}
        </p>
      )}
    </section>
  );
}
