CREATE OR REPLACE FUNCTION public.sync_booking_occupancy_internal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE public.class_schedules cs
       SET booked_count = CASE
         WHEN COALESCE(cs.status, 'scheduled') IN ('cancelled', 'source_removed') THEN 0
         ELSE public.class_effective_bookings(cs.capacity,
           (SELECT count(*)::int FROM public.bookings b WHERE b.schedule_id = cs.id AND b.status <> 'cancelled'),
           cs.source_spots_remaining)
       END
     WHERE cs.id = OLD.schedule_id;
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.schedule_id IS DISTINCT FROM NEW.schedule_id THEN
    UPDATE public.class_schedules cs
       SET booked_count = CASE
         WHEN COALESCE(cs.status, 'scheduled') IN ('cancelled', 'source_removed') THEN 0
         ELSE public.class_effective_bookings(cs.capacity,
           (SELECT count(*)::int FROM public.bookings b WHERE b.schedule_id = cs.id AND b.status <> 'cancelled'),
           cs.source_spots_remaining)
       END
     WHERE cs.id = OLD.schedule_id;
  END IF;
  UPDATE public.class_schedules cs
     SET booked_count = CASE
       WHEN COALESCE(cs.status, 'scheduled') IN ('cancelled', 'source_removed') THEN 0
       ELSE public.class_effective_bookings(cs.capacity,
         (SELECT count(*)::int FROM public.bookings b WHERE b.schedule_id = cs.id AND b.status <> 'cancelled'),
         cs.source_spots_remaining)
     END
   WHERE cs.id = NEW.schedule_id;
  RETURN NEW;
END;
$$;

GRANT EXECUTE ON FUNCTION public.class_effective_bookings(integer,integer,integer) TO anon, authenticated, service_role;