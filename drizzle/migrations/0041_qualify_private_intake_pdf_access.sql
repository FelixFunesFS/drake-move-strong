ALTER POLICY "Read authorized intake PDF" ON storage.objects USING (
 bucket_id = 'client-intakes' AND EXISTS (SELECT 1 FROM public.client_intakes i WHERE i.pdf_path = storage.objects.name)
);