"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Star } from "lucide-react";
import { bookingErrorMessage } from "@/lib/i18n/booking-errors";

type Props = {
  slug: string;
  appointmentId: string;
  visitId?: string | null;
  employeeId?: string | null;
  employeeName?: string | null;
  guestToken?: string;
  onSubmitted?: () => void;
  compact?: boolean;
};

const STARS = [1, 2, 3, 4, 5];

export function RatingForm({
  slug,
  appointmentId,
  visitId,
  employeeId,
  employeeName,
  guestToken,
  onSubmitted,
  compact = false,
}: Props) {
  const t = useTranslations("client");
  const [storeRating, setStoreRating] = useState(0);
  const [workerRating, setWorkerRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasWorker = Boolean(employeeId && employeeName);
  const canSubmit = storeRating >= 1 && (!hasWorker || workerRating >= 1);

  const submit = async () => {
    if (busy || !canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          appointmentId,
          visitId: visitId ?? undefined,
          rating: storeRating,
          workerRating: hasWorker ? workerRating : undefined,
          employeeId: hasWorker ? employeeId : undefined,
          comment: comment.trim() || undefined,
          guestToken,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message ?? "Failed");
      setDone(true);
      onSubmitted?.();
    } catch (e) {
      setError(bookingErrorMessage(t, e instanceof Error ? e.message : null));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <p className="rounded-xl bg-emerald-50 px-4 py-3 text-center text-sm font-semibold text-emerald-700">
        {t("ratingThanks")}
      </p>
    );
  }

  const starRow = (value: number, onChange: (n: number) => void, size: string) => (
    <div className="mt-2 flex justify-center gap-1">
      {STARS.map((n) => (
        <button key={n} type="button" onClick={() => onChange(n)} aria-label={`${n}`} className="p-1">
          <Star className={`${size} ${n <= value ? "fill-amber-400 text-amber-400" : "text-[#c5c6cd]"}`} />
        </button>
      ))}
    </div>
  );

  const size = compact ? "h-7 w-7" : "h-9 w-9";

  return (
    <div className="rounded-2xl bg-[#f6f7f9] p-4 text-start">
      <p className="text-xs text-[#45474c]">{t("rateVisitHint")}</p>

      <div className="mt-3">
        <p className="text-sm font-semibold text-[#091426]">{t("storeRating")}</p>
        {starRow(storeRating, setStoreRating, size)}
      </div>

      {hasWorker && (
        <div className="mt-4 border-t border-[#c5c6cd]/50 pt-4">
          <p className="text-sm font-semibold text-[#091426]">
            {t("workerRating")} · {employeeName}
          </p>
          {starRow(workerRating, setWorkerRating, size)}
        </div>
      )}

      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder={t("rateVisitComment")}
        rows={compact ? 2 : 3}
        className="mt-3 w-full rounded-xl border border-[#c5c6cd]/70 bg-white px-3 py-2 text-sm outline-none"
      />
      {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
      <button
        type="button"
        onClick={() => void submit()}
        disabled={busy || !canSubmit}
        className="mp-solid mt-3 w-full rounded-full px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
      >
        {busy ? t("scanWorking") : t("submitRating")}
      </button>
    </div>
  );
}
