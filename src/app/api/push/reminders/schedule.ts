import { daysBetween } from "@/lib/format"

export function romeHour(now = new Date()): number {
  const str = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Rome",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(now)
  return (Number(str) || 0) % 24
}

export function romeDateISO(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}

export function isCheckinDue(latestCheckinDate: string | null, todayIso: string, cadenceDays: number): boolean {
  if (!latestCheckinDate) return true
  return daysBetween(latestCheckinDate, todayIso) >= cadenceDays
}
