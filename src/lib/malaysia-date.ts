/** Calendar dates in the centre's time zone (Malaysia), whatever time zone the server runs in. */
const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" });
const MONTH = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit" });

/** "YYYY-MM-DD" in Malaysia; today when no date is given. */
export const myDay = (date: Date = new Date()) => DAY.format(date);
/** "YYYY-MM" in Malaysia; this month when no date is given. */
export const myMonth = (date: Date = new Date()) => MONTH.format(date).slice(0, 7);
