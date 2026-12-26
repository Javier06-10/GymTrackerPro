import { Injectable } from '@angular/core';
import { supabase } from './supabase';
import { BUCKET_FOTOS, FotoMedida, PosicionFoto, medidasReducidas, rutaFoto } from './fotos';

/** Las URLs firmadas duran 1 hora; al volver a la pestaña se piden de nuevo. */
const SEGUNDOS_URL = 3600;

function fotoDeFila(f: any, url: string | null): FotoMedida {
  return { id: f.id, atletaId: f.atleta_id, medidaId: f.medida_id, posicion: f.posicion, ruta: f.ruta, url };
}

/** Reduce la foto a 1280 px en su lado mayor y la guarda como JPEG (~200–400 KB). */
export function comprimirFoto(archivo: File, max = 1280, calidad = 0.82): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const src = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      const { w, h } = medidasReducidas(img.naturalWidth, img.naturalHeight, max);
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(src);
      cv.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo procesar la foto'))), 'image/jpeg', calidad);
    };
    img.onerror = () => {
      URL.revokeObjectURL(src);
      reject(new Error('No se pudo leer la imagen. Prueba con una foto JPG o PNG.'));
    };
    img.src = src;
  });
}

/** Fotos de progreso: bucket privado + tabla fotos_medida (migración 0018). */
@Injectable({ providedIn: 'root' })
export class FotosService {
  async listar(atletaId: string): Promise<FotoMedida[]> {
    const { data, error } = await supabase.from('fotos_medida').select('*').eq('atleta_id', atletaId);
    if (error) throw error;
    const filas = data ?? [];
    if (!filas.length) return [];
    const { data: firmadas } = await supabase.storage.from(BUCKET_FOTOS).createSignedUrls(filas.map((f: any) => f.ruta), SEGUNDOS_URL);
    return filas.map((f: any, i: number) => fotoDeFila(f, firmadas?.[i]?.signedUrl ?? null));
  }

  /** Sube (o reemplaza) la foto de una posición de una medición. */
  async subir(atletaId: string, medidaId: string, posicion: PosicionFoto, archivo: File, anterior?: FotoMedida): Promise<FotoMedida> {
    const { data: s } = await supabase.auth.getSession();
    const uid = s.session?.user.id;
    if (!uid) throw new Error('Tu sesión expiró. Vuelve a entrar.');
    const blob = await comprimirFoto(archivo);
    const ruta = rutaFoto(uid, atletaId, medidaId, posicion);
    const sub = await supabase.storage.from(BUCKET_FOTOS).upload(ruta, blob, { contentType: 'image/jpeg', upsert: false });
    if (sub.error) throw sub.error;

    if (anterior) {
      const { error } = await supabase.from('fotos_medida').delete().eq('id', anterior.id);
      if (error) {
        await supabase.storage.from(BUCKET_FOTOS).remove([ruta]);
        throw error;
      }
    }
    const { data, error } = await supabase
      .from('fotos_medida')
      .insert({ atleta_id: atletaId, medida_id: medidaId, posicion, ruta })
      .select()
      .single();
    if (error) {
      await supabase.storage.from(BUCKET_FOTOS).remove([ruta]);
      throw error;
    }
    if (anterior) await supabase.storage.from(BUCKET_FOTOS).remove([anterior.ruta]);
    const { data: firmada } = await supabase.storage.from(BUCKET_FOTOS).createSignedUrl(ruta, SEGUNDOS_URL);
    return fotoDeFila(data, firmada?.signedUrl ?? null);
  }

  async eliminar(foto: FotoMedida): Promise<void> {
    const { error } = await supabase.from('fotos_medida').delete().eq('id', foto.id);
    if (error) throw error;
    await supabase.storage.from(BUCKET_FOTOS).remove([foto.ruta]);
  }

  /**
   * Borra los archivos de las fotos de una medición o de un atleta antes de borrarlos a ellos
   * (las filas caen solas por la llave foránea, los archivos no). Si la migración 0018 aún no
   * está aplicada, no hace nada: borrar la medición o el atleta no debe fallar por esto.
   */
  async limpiarArchivos(filtro: { medidaId?: string; atletaId?: string }): Promise<void> {
    const columna = filtro.medidaId ? 'medida_id' : filtro.atletaId ? 'atleta_id' : null;
    if (!columna) return;
    try {
      const { data, error } = await supabase.from('fotos_medida').select('ruta').eq(columna, (filtro.medidaId ?? filtro.atletaId)!);
      if (error || !data?.length) return;
      await supabase.storage.from(BUCKET_FOTOS).remove(data.map((f: any) => f.ruta));
    } catch {
      // Sin red o sin la migración: los archivos quedan huérfanos, pero el borrado sigue.
    }
  }
}
