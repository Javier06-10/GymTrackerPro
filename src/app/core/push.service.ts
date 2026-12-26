import { Injectable, inject, signal } from '@angular/core';
import { SwPush } from '@angular/service-worker';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { supabase } from './supabase';

/** Permiso actual del navegador (se lee cada vez: cambia cuando el usuario responde). */
function permisoAvisos(): NotificationPermission {
  return Notification.permission;
}

/**
 * Avisos en el teléfono del entrenador (Web Push con el service worker de Angular).
 * Solo funciona en producción (con service worker), con la llave VAPID pública configurada
 * y en navegadores que admiten avisos. En iPhone hace falta la app instalada en la pantalla de inicio.
 */
@Injectable({ providedIn: 'root' })
export class PushService {
  private readonly sw = inject(SwPush);

  readonly disponible = this.sw.isEnabled && !!environment.vapidPublico && typeof Notification !== 'undefined';
  /** Este navegador ya tiene los avisos activados. */
  readonly activo = signal(false);

  constructor() {
    if (this.disponible) this.sw.subscription.subscribe((s) => this.activo.set(!!s));
  }

  /** Pide permiso al navegador y guarda este equipo para recibir los avisos. */
  async activar(): Promise<void> {
    if (!this.disponible) throw new Error('Este navegador no admite avisos.');
    if (permisoAvisos() === 'denied') {
      throw new Error('El navegador tiene bloqueados los avisos de Coach Fénix. Permítelos en los ajustes del sitio y vuelve a intentarlo.');
    }
    let sub: PushSubscription;
    try {
      sub = await this.sw.requestSubscription({ serverPublicKey: environment.vapidPublico });
    } catch {
      throw new Error(
        permisoAvisos() === 'denied'
          ? 'No se dio permiso para los avisos. Puedes permitirlos en los ajustes del sitio y volver a intentarlo.'
          : 'No se pudieron activar los avisos en este navegador. Prueba con la app instalada o con Chrome.',
      );
    }
    const j = sub.toJSON();
    const { error } = await supabase.rpc('registrar_dispositivo_push', {
      p_endpoint: j.endpoint,
      p_p256dh: j.keys?.['p256dh'] ?? '',
      p_auth: j.keys?.['auth'] ?? '',
      p_agente: navigator.userAgent.slice(0, 200),
    });
    if (error) {
      await sub.unsubscribe().catch(() => undefined);
      throw error;
    }
    this.activo.set(true);
  }

  /** Deja de recibir avisos en este equipo. */
  async desactivar(): Promise<void> {
    const sub = await firstValueFrom(this.sw.subscription);
    if (sub) {
      const { error } = await supabase.from('dispositivos_push').delete().eq('endpoint', sub.endpoint);
      if (error) throw error;
      await this.sw.unsubscribe().catch(() => undefined);
    }
    this.activo.set(false);
  }
}
