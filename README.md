# lore — el archivo del grupo

Una pequeña web para guardar las frases, momentos y confesiones que se convierten en historia de grupo. Está hecha para usar desde el celular, sin perfiles con email y sin costo de hosting propio.

## Qué incluye

- Crear grupos e invitar a amigos con un enlace.
- Guardar recuerdos por categoría y reaccionar con emojis.
- Actualizar el feed automáticamente cada 12 segundos.
- Modo demo inmediato con datos guardados solo en el navegador.
- Modo compartido con Supabase y políticas de acceso por grupo.

## Probar la demo

Necesitás Node.js 20.19 o posterior.

```bash
npm install
npm run dev
```

Sin variables de entorno, la app abre una demo y guarda tus cambios en el almacenamiento local del navegador. La demo sirve para probar la interfaz, pero sus grupos no se sincronizan entre dispositivos.

## Activar grupos compartidos

1. Creá un proyecto en [Supabase](https://supabase.com/). Su plan gratuito alcanza para probar y proyectos pequeños; revisá sus límites y condiciones vigentes.
2. En la configuración de autenticación del proyecto, habilitá el inicio de sesión anónimo.
3. En el SQL Editor de Supabase, ejecutá el contenido de [`supabase/schema.sql`](./supabase/schema.sql). El esquema restringe grupos, recuerdos y reacciones a sus integrantes; las invitaciones usan tokens aleatorios como enlaces de acceso.
4. Copiá `.env.example` como `.env.local` y completá los datos del proyecto:

   ```env
   VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
   VITE_SUPABASE_ANON_KEY=tu-clave-publica
   ```

   La clave `anon`/publishable está diseñada para estar en el navegador; nunca uses ni publiques la `service_role` key.
5. Reiniciá `npm run dev`. Al crear un grupo, copiá el enlace de invitación y abrilo desde otro dispositivo para probar la sincronización.

Los enlaces dan acceso al grupo a quien los tenga. Compartilos solo con gente de confianza y no publiques información sensible en los recuerdos.

## Publicar

Podés subir este directorio como repositorio a GitHub y desplegarlo gratis en Vercel o Netlify. Configurá `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` como variables de entorno del deploy y usá `npm run build` como comando de build; la carpeta de salida es `dist`.

El repositorio contiene el código y el esquema, no las credenciales de tu proyecto. No subas `.env.local`.

## Stack

- React + Vite
- Supabase Auth anónimo, Postgres y Row Level Security
- Lucide icons

## Licencia

MIT. Ver [`LICENSE`](./LICENSE).
