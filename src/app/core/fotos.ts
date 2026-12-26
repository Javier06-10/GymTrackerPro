/* ============================================================
   FOTOS DE PROGRESO — reglas puras (sin Supabase ni DOM), con pruebas.
   ============================================================ */
import { Medida } from './modelos';

export type PosicionFoto = 'frente' | 'lado' | 'espalda';

export const POSICIONES_FOTO: [PosicionFoto, string][] = [
  ['frente', 'Frente'],
  ['lado', 'Lado'],
  ['espalda', 'Espalda'],
];

export const BUCKET_FOTOS = 'fotos-progreso';

export interface FotoMedida {
  id: string;
  atletaId: string;
  medidaId: string;
  posicion: PosicionFoto;
  ruta: string;
  /** URL firmada (1 hora). null si no se pudo firmar. */
  url: string | null;
}

/** Ruta dentro del bucket: la primera carpeta es el entrenador (la exige la política de Storage). */
export function rutaFoto(trainerId: string, atletaId: string, medidaId: string, posicion: PosicionFoto, marca = Date.now()): string {
  return `${trainerId}/${atletaId}/${medidaId}/${posicion}-${marca}.jpg`;
}

/** Tamaño final de una foto que se reduce para que su lado mayor no pase de `max`. Nunca agranda. */
export function medidasReducidas(ancho: number, alto: number, max = 1280): { w: number; h: number } {
  const escala = Math.min(1, max / Math.max(ancho, alto, 1));
  return { w: Math.max(1, Math.round(ancho * escala)), h: Math.max(1, Math.round(alto * escala)) };
}

/**
 * Antes y ahora para una posición: la foto de la medición más antigua y la de la más reciente
 * que tengan foto en esa posición. null si hay menos de dos mediciones con foto.
 */
export function antesYAhora(fotos: FotoMedida[], medidas: Medida[], posicion: PosicionFoto): { antes: FotoMedida; ahora: FotoMedida; fechaAntes: string; fechaAhora: string } | null {
  const fechaDe = new Map(medidas.map((m) => [m.id, m.fecha]));
  const conFecha = fotos
    .filter((f) => f.posicion === posicion && fechaDe.has(f.medidaId))
    .map((f) => ({ f, fecha: fechaDe.get(f.medidaId)! }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (conFecha.length < 2) return null;
  const a = conFecha[0];
  const z = conFecha[conFecha.length - 1];
  return { antes: a.f, ahora: z.f, fechaAntes: a.fecha, fechaAhora: z.fecha };
}
