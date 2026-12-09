/** The class fields the member home shows, shared by its hero card and class list. */
export interface SessionRow {
  id: string;
  start_time: string;
  end_time: string;
  capacity: number;
  booked_count: number | null;
  instructor_name: string | null;
  classes: { is_online: boolean | null; location: string | null; class_types: { name: string } | null } | null;
}
export interface UpcomingBooking { id: string; schedule_id: string; class_schedules: SessionRow }

export const sessionName = (session: SessionRow) => session.classes?.class_types?.name ?? 'Studio Class';
export const spotsLeft = (session: SessionRow) => Math.max(0, session.capacity - (session.booked_count ?? 0));
