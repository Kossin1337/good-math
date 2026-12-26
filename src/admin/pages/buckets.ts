import { formatDate, monthLabel, shortDate, shortMonth, weekdayShort } from "../data/format";
import type { Bucket, Period } from "../data/stats";

/** Short label for the axis and a longer one for the tooltip. */
export const bucketLabels = (buckets: Bucket[], unit: Period["unit"]) => ({
  labels: buckets.map((b) => (unit === "month" ? shortMonth(b.from) : shortDate(b.from))),
  tips: buckets.map((b) =>
    unit === "day" ? `${weekdayShort(b.from)} ${formatDate(b.from)}` : unit === "week" ? `${shortDate(b.from)}–${formatDate(b.to)}` : monthLabel(b.from.slice(0, 7))
  ),
});
