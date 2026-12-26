// Envío de avisos Web Push a los teléfonos del entrenador (tabla dispositivos_push).
// Secretos: VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY (par generado con `npx web-push generate-vapid-keys`),
// y opcional VAPID_SUBJECT (por defecto mailto:hola@coachfenix.com). Sin llaves no se manda nada.
import webpush from 'npm:web-push@3.6.7';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

export interface Aviso {
  titulo: string;
  cuerpo: string;
}

export function pushConfigurado(): boolean {
  const pub = Deno.env.get('VAPID_PUBLIC_KEY');
  const priv = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!pub || !priv) return false;
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:hola@coachfenix.com', pub, priv);
  return true;
}

/** Formato que entiende el service worker de Angular (ngsw): al tocar el aviso abre el panel. */
function carga(a: Aviso): string {
  return JSON.stringify({
    notification: {
      title: a.titulo,
      body: a.cuerpo,
      icon: '/icons/icon-192x192.png',
      badge: '/icons/icon-96x96.png',
      tag: 'recordatorios',
      data: { onActionClick: { default: { operation: 'navigateLastFocusedOrOpen', url: '/panel' } } },
    },
  });
}

/** Manda el aviso a todos los teléfonos del entrenador. Borra los que ya no existen (404/410). */
export async function enviarAvisos(db: SupabaseClient, trainerId: string, aviso: Aviso): Promise<{ enviados: number; errores: string[] }> {
  const { data, error } = await db.from('dispositivos_push').select('id, endpoint, p256dh, auth').eq('trainer_id', trainerId);
  if (error || !data?.length) return { enviados: 0, errores: error ? [error.message] : [] };
  const res = { enviados: 0, errores: [] as string[] };
  for (const d of data) {
    try {
      await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, carga(aviso), { TTL: 12 * 3600 });
      res.enviados++;
      await db.from('dispositivos_push').update({ ultimo_error: null }).eq('id', d.id);
    } catch (e) {
      const codigo = (e as { statusCode?: number }).statusCode;
      if (codigo === 404 || codigo === 410) {
        await db.from('dispositivos_push').delete().eq('id', d.id); // el navegador canceló la suscripción
      } else {
        const motivo = `${codigo ?? ''} ${(e as Error).message ?? 'error'}`.trim().slice(0, 300);
        res.errores.push(motivo);
        await db.from('dispositivos_push').update({ ultimo_error: motivo }).eq('id', d.id);
      }
    }
  }
  return res;
}
