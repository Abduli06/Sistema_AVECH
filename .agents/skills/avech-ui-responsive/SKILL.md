---
name: avech-ui-responsive
description: Estándares de interfaz mobile-first, compresión de fotografías en navegador y componentes reutilizables para cancha (móvil, tablet y escritorio).
---

# Estándares UI Responsive y Manejo de Imágenes

1. **Mobile-First real (360px a 1440px):**
   - Los entrenadores y administradores usarán el sistema desde celulares en gimnasios.
   - En pantallas móviles (`< 768px`), transforma tablas densas en tarjetas apiladas (*cards*) con acciones táctiles grandes (mínimo `44px` de alto) y navegación inferior o drawer lateral limpio.
2. **Compresión obligatoria de fotos en cliente:**
   - Antes de subir cualquier imagen a Supabase Storage (`fotos-atletas`), procésala en el navegador usando `<canvas>` o `browser-image-compression`:
     - Redimensionar máximo a `600x600 px`.
     - Convertir a `image/webp` (calidad `0.80`) con peso objetivo `< 150 KB`.
   - Permitir captura directa desde cámara trasera/frontal en móvil (`accept="image/*"`) o selección de galería.
3. **Idioma y Retroalimentación:**
   - Toda la interfaz, etiquetas, placeholders, validaciones y notificaciones (`toast`) deben estar en **español claro** adaptado al voleibol federado mexicano (CURP, SIRED, Cédula, Roster, Rama, Categoría).
