/**
 * Meetup hold deadline helper — shared by the storefront (src/lib/businessHours.ts)
 * and the send-order-email Edge Function.
 *
 * Pure TypeScript: no browser or Node APIs. All wall-clock math uses
 * Intl.DateTimeFormat with the IANA zone "America/New_York", so it is DST-safe
 * (never hardcode UTC-4 or UTC-5).
 *
 * Rule: a meetup hold is kept for 120 business minutes inside 08:00–22:00 ET,
 * every day (Mon–Sun, weekends included).
 *   * held before 08:00 ET  -> starts at 08:00 ET same day  -> 10:00 AM ET
 *   * held 08:00–20:00 ET   -> +120 minutes same day
 *   * held 20:00–22:00 ET   -> uses the minutes left until 22:00 ET, the rest
 *                              carries over to 08:00 ET the next day
 *   * held at/after 22:00 ET -> starts at 08:00 ET the next day -> 10:00 AM ET
 *
 * This file ONLY calculates the deadline for display. It never cancels an order.
 */

export const BUSINESS_TIME_ZONE = "America/New_York";
export const BUSINESS_OPEN_MINUTES = 8 * 60;
export const BUSINESS_CLOSE_MINUTES = 22 * 60;
export const MEETUP_HOLD_MINUTES = 120;

export type HoldLang = "en" | "es";

export type MeetupHoldDeadline = {
  /** Absolute deadline. Null when heldAt is missing or invalid. */
  deadline: Date | null;
  /** Formatted ET deadline, e.g. "10:00 AM ET", "Tomorrow 9:00 AM ET". Null when heldAt is missing. */
  label: string | null;
  /** True when `now` is later than the deadline. */
  isPastDeadline: boolean;
};

type EtParts = { year: number; month: number; day: number; minutes: number };

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const timeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: BUSINESS_TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: BUSINESS_TIME_ZONE,
  month: "short",
  day: "numeric",
});

/** Removes the narrow no-break spaces some ICU builds put before AM/PM. */
function clean(text: string): string {
  return text.replace(/[\u202f\u00a0]/g, " ");
}

/** ET wall-clock parts of an absolute instant. */
function etParts(date: Date): EtParts {
  const parts = partsFormatter.formatToParts(date);
  const num = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((part) => part.type === type);
    return found ? Number(found.value) : 0;
  };
  return {
    year: num("year"),
    month: num("month"),
    day: num("day"),
    // h23 gives 00–23; the % 24 guard covers runtimes that still return 24 at midnight.
    minutes: (num("hour") % 24) * 60 + num("minute"),
  };
}

/**
 * Converts an ET wall-clock time to an absolute Date.
 * `day` may overflow (for example day + 1 at month end); Date.UTC rolls it over.
 */
function etWallTimeToUtc(year: number, month: number, day: number, minutes: number): Date {
  const wallAsGuessUtc = Date.UTC(year, month - 1, day, 0, minutes);
  let ts = wallAsGuessUtc;
  // Two passes settle the UTC offset even when the first guess lands near a DST switch.
  for (let pass = 0; pass < 2; pass += 1) {
    const p = etParts(new Date(ts));
    const pWallAsUtc = Date.UTC(p.year, p.month - 1, p.day, 0, p.minutes);
    const offset = pWallAsUtc - ts; // ET minus UTC at that moment
    ts = wallAsGuessUtc - offset;
  }
  return new Date(ts);
}

function formatDeadlineLabel(deadline: Date, now: Date, lang: HoldLang): string {
  const time = clean(timeFormatter.format(deadline));
  const d = etParts(deadline);
  const n = etParts(now);
  const dayDiff = Math.round(
    (Date.UTC(d.year, d.month - 1, d.day) - Date.UTC(n.year, n.month - 1, n.day)) / 86400000,
  );
  if (dayDiff === 0) return lang === "es" ? `Hoy ${time} ET` : `${time} ET`;
  if (dayDiff === 1) return lang === "es" ? `Mañana ${time} ET` : `Tomorrow ${time} ET`;
  if (dayDiff === -1) return lang === "es" ? `Ayer ${time} ET` : `Yesterday ${time} ET`;
  return `${clean(dateFormatter.format(deadline))} ${time} ET`;
}

/**
 * Returns the ET deadline for a meetup hold that started at `heldAt`.
 * Missing, empty, or invalid input returns { deadline: null, label: null, isPastDeadline: false }.
 */
export function getMeetupHoldDeadline(
  heldAt: string | Date | null | undefined,
  now: Date = new Date(),
  lang: HoldLang = "en",
): MeetupHoldDeadline {
  const empty: MeetupHoldDeadline = { deadline: null, label: null, isPastDeadline: false };
  if (heldAt === null || heldAt === undefined || heldAt === "") return empty;
  const held = heldAt instanceof Date ? heldAt : new Date(heldAt);
  if (Number.isNaN(held.getTime())) return empty;

  const start = etParts(held);
  let dayOffset = 0;
  let endMinutes: number;

  if (start.minutes < BUSINESS_OPEN_MINUTES) {
    // Before opening: the clock starts at 08:00 ET the same day.
    endMinutes = BUSINESS_OPEN_MINUTES + MEETUP_HOLD_MINUTES;
  } else if (start.minutes < BUSINESS_CLOSE_MINUTES - MEETUP_HOLD_MINUTES) {
    // Between 08:00 and 20:00 ET: two hours the same day.
    endMinutes = start.minutes + MEETUP_HOLD_MINUTES;
  } else if (start.minutes < BUSINESS_CLOSE_MINUTES) {
    // Between 20:00 and 22:00 ET: use what is left today, carry the rest to 08:00 ET tomorrow.
    dayOffset = 1;
    endMinutes = BUSINESS_OPEN_MINUTES + (start.minutes - (BUSINESS_CLOSE_MINUTES - MEETUP_HOLD_MINUTES));
  } else {
    // At or after 22:00 ET: the clock starts at 08:00 ET the next day.
    dayOffset = 1;
    endMinutes = BUSINESS_OPEN_MINUTES + MEETUP_HOLD_MINUTES;
  }

  const deadline = etWallTimeToUtc(start.year, start.month, start.day + dayOffset, endMinutes);
  const safeNow = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  return {
    deadline,
    label: formatDeadlineLabel(deadline, safeNow, lang),
    isPastDeadline: safeNow.getTime() > deadline.getTime(),
  };
}
