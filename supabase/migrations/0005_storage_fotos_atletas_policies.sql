-- ============================================================================
-- MIGRACIÓN 0005: POLÍTICAS STORAGE BUCKET `fotos-atletas` (INSERT/UPDATE/DELETE)
-- ============================================================================
-- Habilita explícitamente la eliminación y reemplazo de fotografías oficiales
-- en el bucket `fotos-atletas` para usuarios autenticados con perfil ACTIVO
-- (ADMIN y ENTRENADOR), evitando archivos huérfanos y permitiendo borrar fotos
-- subidas por error.

DROP POLICY IF EXISTS "Usuarios autenticados suben fotos" ON storage.objects;
CREATE POLICY "Usuarios autenticados suben fotos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'fotos-atletas'
    AND EXISTS (
      SELECT 1 FROM public.perfiles_usuario
      WHERE id = auth.uid() AND estado = 'ACTIVO'
    )
  );

DROP POLICY IF EXISTS "Usuarios autenticados actualizan fotos" ON storage.objects;
CREATE POLICY "Usuarios autenticados actualizan fotos" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'fotos-atletas'
    AND EXISTS (
      SELECT 1 FROM public.perfiles_usuario
      WHERE id = auth.uid() AND estado = 'ACTIVO'
    )
  )
  WITH CHECK (
    bucket_id = 'fotos-atletas'
    AND EXISTS (
      SELECT 1 FROM public.perfiles_usuario
      WHERE id = auth.uid() AND estado = 'ACTIVO'
    )
  );

DROP POLICY IF EXISTS "Usuarios autenticados eliminan fotos" ON storage.objects;
CREATE POLICY "Usuarios autenticados eliminan fotos" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'fotos-atletas'
    AND EXISTS (
      SELECT 1 FROM public.perfiles_usuario
      WHERE id = auth.uid() AND estado = 'ACTIVO'
    )
  );
