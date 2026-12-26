import { FotoMedida, antesYAhora, medidasReducidas, rutaFoto } from './fotos';
import { Medida } from './modelos';

const medida = (id: string, fecha: string) => ({ id, fecha, peso: 180 }) as unknown as Medida;
const foto = (id: string, medidaId: string, posicion: FotoMedida['posicion']): FotoMedida =>
  ({ id, atletaId: 'a1', medidaId, posicion, ruta: `t/a1/${medidaId}/${posicion}.jpg`, url: null });

describe('Fotos de progreso', () => {
  it('la ruta empieza por la carpeta del entrenador', () => {
    expect(rutaFoto('t1', 'a1', 'm1', 'frente', 123)).toBe('t1/a1/m1/frente-123.jpg');
  });

  it('reduce al lado mayor sin agrandar fotos pequeñas', () => {
    expect(medidasReducidas(4000, 3000, 1280)).toEqual({ w: 1280, h: 960 });
    expect(medidasReducidas(3000, 4000, 1280)).toEqual({ w: 960, h: 1280 });
    expect(medidasReducidas(800, 600, 1280)).toEqual({ w: 800, h: 600 });
  });

  it('antes y ahora: la medición más antigua y la más reciente con foto en esa posición', () => {
    const medidas = [medida('m1', '2026-10-01'), medida('m2', '2026-11-01'), medida('m3', '2026-12-01')];
    const fotos = [foto('f3', 'm3', 'frente'), foto('f1', 'm1', 'frente'), foto('f2', 'm2', 'frente'), foto('l2', 'm2', 'lado')];
    const r = antesYAhora(fotos, medidas, 'frente')!;
    expect(r.antes.id).toBe('f1');
    expect(r.ahora.id).toBe('f3');
    expect(r.fechaAntes).toBe('2026-10-01');
    expect(r.fechaAhora).toBe('2026-12-01');
  });

  it('con una sola foto en la posición no hay comparación', () => {
    const medidas = [medida('m1', '2026-10-01'), medida('m2', '2026-11-01')];
    expect(antesYAhora([foto('l2', 'm2', 'lado')], medidas, 'lado')).toBeNull();
    expect(antesYAhora([foto('l2', 'm2', 'lado')], medidas, 'frente')).toBeNull();
  });

  it('ignora fotos de mediciones que ya no existen', () => {
    const medidas = [medida('m2', '2026-11-01')];
    expect(antesYAhora([foto('f1', 'borrada', 'frente'), foto('f2', 'm2', 'frente')], medidas, 'frente')).toBeNull();
  });
});
