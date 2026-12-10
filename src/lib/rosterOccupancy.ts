/** Effective occupancy is not a list of PunchPass names and must never be labelled as one. */
export function rosterOccupancy(bookedCount: number | null | undefined, bookings: { status: string }[]) {
  const appBookings = bookings.filter(row => ['confirmed', 'completed', 'no_show'].includes(row.status)).length;
  const effective = bookedCount == null || !Number.isFinite(bookedCount) ? null : Math.max(0, bookedCount);
  return { appBookings, effective, additionalHeld: effective == null ? 0 : Math.max(0, effective - appBookings) };
}