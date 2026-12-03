export interface PlanSummary {
  name: string;
  price: number;
  billing_interval: string;
}

export interface MembershipMetricRow {
  status: string | null;
  plan?: PlanSummary | null;
}

export interface ScheduleMetricRow {
  capacity: number;
  booked_count: number | null;
}

export function calculateEstimatedMrr(memberships: MembershipMetricRow[]): number {
  return memberships.reduce((sum, m) => {
    if (m.status !== "active" || !m.plan) return sum;
    if (m.plan.billing_interval === "four_week" || m.plan.billing_interval === "monthly") {
      return sum + Number(m.plan.price || 0);
    }
    return sum;
  }, 0);
}

export function calculateFillRate(schedules: ScheduleMetricRow[]): number {
  const totalCap = schedules.reduce((sum, s) => sum + Math.max(0, s.capacity || 0), 0);
  if (totalCap === 0) return 0;
  const totalBooked = schedules.reduce((sum, s) => sum + Math.max(0, s.booked_count || 0), 0);
  return Math.round((totalBooked / totalCap) * 100);
}

export function calculateIntroConversionRate(introUsers: number, convertedUsers: number): number {
  if (introUsers <= 0) return 0;
  return Math.round((Math.min(convertedUsers, introUsers) / introUsers) * 100);
}

export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const escape = (val: string | number | null | undefined) => {
    const str = String(val ?? "");
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  return [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
}