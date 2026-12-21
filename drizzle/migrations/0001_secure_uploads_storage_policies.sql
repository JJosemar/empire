DROP POLICY IF EXISTS "Anyone can upload receipts and images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload" ON storage.objects;
DROP POLICY IF EXISTS "Public can view uploads" ON storage.objects;
DROP POLICY IF EXISTS "Users can update own uploads" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can view ab-test images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload ab-test images" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own ab-test images" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own ab-test images" ON storage.objects;

CREATE POLICY "Public checkout may upload receipts"
ON storage.objects
FOR INSERT
TO anon, authenticated
WITH CHECK (
  bucket_id = 'uploads'
  AND (storage.foldername(name))[1] = 'receipts'
  AND storage.extension(name) IN ('pdf', 'jpg', 'jpeg', 'png', 'webp')
);

CREATE POLICY "Authenticated users may upload own files"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'uploads'
  AND (
    name LIKE auth.uid()::text || '-%'
    OR (storage.foldername(name))[1] = auth.uid()::text
    OR (
      (storage.foldername(name))[1] IN ('checkout-media', 'avatars', 'orderbumps', 'ai-assistant')
      AND (storage.foldername(name))[2] = auth.uid()::text
    )
  )
);

CREATE POLICY "Public may read checkout media"
ON storage.objects
FOR SELECT
TO public
USING (
  bucket_id = 'uploads'
  AND (
    (storage.foldername(name))[1] IN ('checkout-media', 'orderbumps')
    OR name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-logo-[^/]+$'
  )
);

CREATE POLICY "Users may read own uploads"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'uploads'
  AND owner_id = auth.uid()::text
);

CREATE POLICY "Users may delete own uploads"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'uploads'
  AND owner_id = auth.uid()::text
);

CREATE POLICY "Public may read A B test images"
ON storage.objects
FOR SELECT
TO public
USING (
  bucket_id = 'ab-test-images'
  AND (storage.foldername(name))[1] = 'ab-tests'
);

CREATE POLICY "Authenticated users may upload A B test images"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'ab-test-images'
  AND (storage.foldername(name))[1] = 'ab-tests'
);

CREATE POLICY "Users may update own A B test images"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'ab-test-images'
  AND owner_id = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'ab-test-images'
  AND owner_id = auth.uid()::text
  AND (storage.foldername(name))[1] = 'ab-tests'
);

CREATE POLICY "Users may delete own A B test images"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'ab-test-images'
  AND owner_id = auth.uid()::text
);