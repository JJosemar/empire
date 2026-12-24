ALTER TABLE public.receipts
  ADD COLUMN IF NOT EXISTS file_path TEXT,
  ADD COLUMN IF NOT EXISTS analysis_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS analysis_confidence NUMERIC,
  ADD COLUMN IF NOT EXISTS analysis_reason TEXT,
  ADD COLUMN IF NOT EXISTS analysis_data JSONB,
  ADD COLUMN IF NOT EXISTS decision_source TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_by UUID,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS integrations_triggered_at TIMESTAMPTZ;

UPDATE public.receipts
SET file_path = substring(file_url from 'receipts/[^?]+')
WHERE file_path IS NULL
  AND file_url LIKE '%/uploads/receipts/%';

CREATE INDEX IF NOT EXISTS receipts_file_path_idx
  ON public.receipts (file_path);

CREATE INDEX IF NOT EXISTS receipts_checkout_status_created_idx
  ON public.receipts (checkout_id, status, created_at DESC);

CREATE POLICY "Receipt owners can read private files"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'uploads'
  AND (storage.foldername(name))[1] = 'receipts'
  AND EXISTS (
    SELECT 1
    FROM public.receipts r
    JOIN public.checkouts c ON c.id = r.checkout_id
    WHERE r.file_path = storage.objects.name
      AND (
        c.user_id = (select auth.uid())
        OR (select public.has_role((select auth.uid()), 'admin'))
      )
  )
);