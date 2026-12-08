ALTER POLICY "Read authorized intake PDF" ON storage.objects TO authenticated USING (
 bucket_id = 'client-intakes' AND auth.uid() IS NOT NULL AND EXISTS (
  SELECT 1 FROM public.client_intakes i
  WHERE i.pdf_path = storage.objects.name AND (
   i.user_id = auth.uid() OR public.has_role(auth.uid(), 'admin') OR (
    public.has_role(auth.uid(), 'coach') AND EXISTS (
     SELECT 1 FROM public.member_workout_plans p
     WHERE p.user_id = i.user_id AND p.coach_id = auth.uid() AND p.status = 'active'
    )
   )
  )
 )
);
COMMENT ON POLICY "Read authorized intake PDF" ON storage.objects IS 'Private PDFs require a matching intake and an explicitly authorized caller: the linked member, an admin, or the member''s active assigned coach. Intake row-level security also applies.';