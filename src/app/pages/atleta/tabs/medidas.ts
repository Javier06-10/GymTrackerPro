import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { VistaAvatar, dibujarAvatar } from '../../../core/avatar';
import { GraficaLinea } from '../../../shared/graficas/grafica-linea';
import { DatosService } from '../../../core/datos.service';
import { GRUPOS_MEDIDA, ZONAS, bajarEsBueno, delta, deltaPeso, etiquetaZona, medicionPendiente, serieMedida, ultimaMedida } from '../../../core/dominio';
import { Atleta, Medida } from '../../../core/modelos';
import { AuthService } from '../../../core/auth.service';
import { compararProgreso } from '../../../core/pdf';
import { PdfService } from '../../../core/pdf.service';
import { UiService } from '../../../core/ui.service';
import { abrirWhatsApp } from '../../../core/whatsapp';
import { fmtFecha, hoyISO } from '../../../core/util';
import { Modal } from '../../../shared/modal';
import { SvgSeguroPipe } from '../../../shared/svg-seguro.pipe';
import { Icono } from '../../../shared/icono';
import { UnidadesService } from '../../../core/unidades';
import { grasaDeMedida, lecturaGrasa, serieGrasa } from '../../../core/grasa';
import { FotoMedida, POSICIONES_FOTO, PosicionFoto, antesYAhora } from '../../../core/fotos';
import { FotosService } from '../../../core/fotos.service';

/** Medidas + avatar anatómico evolutivo (portado de tabMedidas). */
@Component({
  selector: 'app-tab-medidas',
  imports: [FormsModule, Modal, SvgSeguroPipe, GraficaLinea, Icono],
  template: `
    @let a = atleta();
    <div class="layout-avatar">
      <div>
        <div class="marco-avatar">
          <div [innerHTML]="avatar() | svgSeguro"></div>
          <div class="mini-avatar" [title]="'Ver ' + vistaOpuesta()" (click)="vista.set(vistaOpuesta())"
            [innerHTML]="miniAvatar() | svgSeguro"></div>
          <div class="vistas-avatar">
            @for (v of vistas; track v[0]) {
              <div class="btn-vista" [class.activa]="vista() === v[0]" (click)="vista.set(v[0])">{{ v[1] }}</div>
            }
          </div>
          <div class="leyenda-avatar">
            <span><span class="punto" style="background:var(--ambar)"></span>Mayor crecimiento</span>
            <span><span class="punto" style="background:var(--verde)"></span>Reducción de abdomen</span>
          </div>
        </div>
        <div class="nota-info" style="margin-top:12px;">
          El avatar cambia su fisonomía con cada medición y con el indicador de composición corporal. Gíralo con los botones Frente / Lado / Espalda.
        </div>
      </div>
      <div>
        <div class="tarjeta">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px;flex-wrap:wrap;">
            <div style="font-weight:800;display:flex;align-items:center;gap:8px;"><app-icono nombre="regla" [tam]="18" /> Historial de progreso corporal</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              @if (a.medidas.length >= 2) {
                <button class="btn btn-suave btn-mini" (click)="resumenWhatsApp()"><app-icono nombre="chat" [tam]="15" /> Resumen</button>
                <button class="btn btn-suave btn-mini" (click)="exportarPDF()"><app-icono nombre="documento" [tam]="15" /> Exportar PDF</button>
              }
              <button class="btn btn-primario btn-mini" (click)="abrirModal()"><app-icono nombre="mas" [tam]="15" /> Nueva medición</button>
            </div>
          </div>
          @if (pendiente(); as mp) {
            @if (mp.vencida) {
              <div style="font-size:12.5px;color:var(--rojo);background:var(--rojo-fondo);border-radius:8px;padding:8px 12px;margin-bottom:12px;">
                <app-icono nombre="alerta" [tam]="14" /> <b>Toca medir:</b> la última medición fue hace {{ mp.dias }} días ({{ fecha(mp.ultFecha) }}).
              </div>
            } @else {
              <div style="font-size:12.5px;color:var(--texto-suave);margin-bottom:12px;">
                <app-icono nombre="reloj" [tam]="14" /> Próxima medición en <b style="color:var(--verde)">{{ mp.proximaEn }} día{{ mp.proximaEn === 1 ? '' : 's' }}</b> · última: {{ fecha(mp.ultFecha) }}
              </div>
            }
          }
          @if (a.medidas.length) {
            @if (grasa(); as g) {
              <div class="grasa-res">
                <div class="gr-pct"><span class="gr-num">{{ g.pct }}<small>%</small></span><span class="chip gr-{{ g.cls }}">{{ g.categoria }}</span></div>
                <div class="gr-detalle">
                  <span>{{ g.medido ? 'Grasa corporal medida' : 'Grasa corporal estimada' }}</span>
                  <span>Masa grasa <b>{{ u.pesoTxt(g.grasaLb) }}</b> · Masa magra <b>{{ u.pesoTxt(g.magraLb) }}</b></span>
                  @if (cambioGrasa(); as c) { <span>Desde la medición anterior: <b [class]="c < 0 ? 'delta-pos' : c > 0 ? 'delta-neg' : 'delta-cero'">{{ c > 0 ? '+' : '' }}{{ c }} %</b></span> }
                </div>
              </div>
            } @else {
              <div class="nota-info" style="margin-bottom:12px;">
                <app-icono nombre="info" [tam]="14" /> Para estimar el <b>% de grasa corporal</b>, registra el <b>cuello</b>{{ a.genero === 'mujer' ? ', la cintura y la cadera' : ' y el abdomen a la altura del ombligo' }} en la próxima medición{{ a.estaturaPies ? '' : ', y la estatura en el perfil' }}.
              </div>
            }
          }
          <div style="font-size:12px;color:var(--tenue);margin-bottom:12px;">Recordar medición cada
            <input class="peso-inline" style="width:44px;text-align:center;" type="number" min="5" max="120"
              [value]="a.frecuenciaMedicion" (change)="guardarFrecuencia($any($event.target).value)" /> días</div>

          @if (!a.medidas.length) {
            <div class="vacio" style="padding:30px;">
              <span class="ic"><app-icono nombre="regla" [tam]="40" /></span>
              <h3>Sin mediciones todavía</h3>
              <p>Registra la primera toma de medidas para activar el avatar evolutivo.</p>
            </div>
          } @else {
            <div class="tabla-scroll"><table>
              <tr><th>Fecha</th><th>Peso ({{ u.uPeso() }})</th><th>% Grasa</th>@for (z of zonas; track z[0]) { <th>{{ z[1] }} ({{ u.uLargo() }})</th> }<th></th></tr>
              @for (m of medidasDesc(); track m.id; let i = $index) {
                @let ant = anterior(i);
                <tr>
                  <td>{{ fecha(m.fecha) }}</td>
                  <td><b>{{ u.peso(m.peso) }}</b> @if (dp(u.peso(m.peso), u.peso(ant?.peso)); as x) { <span [class]="x.cls">{{ x.txt }}</span> }</td>
                  @let gm = pctGrasa(m);
                  <td>{{ gm ?? '—' }} @if (d(gm, ant ? pctGrasa(ant) : null, true); as x) { <span [class]="x.cls">{{ x.txt }}</span> }</td>
                  @for (z of zonas; track z[0]) {
                    <td>{{ u.largo(m[z[0]]) ?? '—' }} @if (d(u.largo(m[z[0]]), u.largo(ant?.[z[0]]), invertida(z[0])); as x) { <span [class]="x.cls">{{ x.txt }}</span> }</td>
                  }
                  <td class="acciones-medida">
                    @if (fotosDisponibles()) {
                      <button class="btn-x" title="Fotos de esta medición" aria-label="Fotos de esta medición" (click)="medidaFotos.set(m)"><app-icono nombre="camara" [tam]="15" />@if (fotosDe(m.id).length; as n) {<span class="n-fotos">{{ n }}</span>}</button>
                    }
                    <button class="btn-x" title="Editar medición" aria-label="Editar medición" (click)="abrirModal(m)"><app-icono nombre="editar" [tam]="15" /></button>
                    <button class="btn-x" title="Eliminar medición" aria-label="Eliminar medición" (click)="eliminar(m)"><app-icono nombre="cerrar" [tam]="15" /></button>
                  </td>
                </tr>
              }
            </table></div>

            @if (a.medidas.length > 1) {
              @let prim = a.medidas[0];
              @let ult = ultima()!;
              <div class="titulo-seccion" style="margin-top:18px;">Progreso total (primera vs última)</div>
              <div class="tabla-scroll"><table>
                <tr><th>Zona</th><th>Inicio</th><th>Actual</th><th>Cambio</th></tr>
                <tr><td>Peso</td><td>{{ u.pesoTxt(prim.peso) }}</td><td>{{ u.pesoTxt(ult.peso) }}</td>
                  <td>@if (dp(u.peso(ult.peso), u.peso(prim.peso)); as x) { <span [class]="x.cls" style="font-size:14px;">{{ x.txt }}</span> }</td></tr>
                @let sg = serieGrasaTotal();
                @if (sg.length >= 2) {
                  <tr><td>% Grasa</td><td>{{ sg[0].valor }} %</td><td>{{ sg[sg.length - 1].valor }} %</td>
                    <td>@if (d(sg[sg.length - 1].valor, sg[0].valor, true); as x) { <span [class]="x.cls" style="font-size:14px;">{{ x.txt }}</span> }</td></tr>
                }
                @for (z of zonas; track z[0]) {
                  <tr><td>{{ z[1] }}</td><td>{{ u.largoTxt(prim[z[0]]) }}</td><td>{{ u.largoTxt(ult[z[0]]) }}</td>
                    <td>@if (d(u.largo(ult[z[0]]), u.largo(prim[z[0]]), invertida(z[0])); as x) { <span [class]="x.cls" style="font-size:14px;">{{ x.txt }}</span> }</td></tr>
                }
              </table></div>
            }

            @if (comparacion(); as c) {
              <div class="titulo-seccion" style="margin-top:18px;display:flex;align-items:center;gap:8px;"><app-icono nombre="camara" [tam]="16" /> Fotos: antes y ahora</div>
              <div class="filtros-grupo" style="margin-bottom:8px;">
                @for (p of posicionesConComparacion(); track p[0]) {
                  <div class="chip-filtro" [class.activo]="p[0] === c.posicion" (click)="posicionComparar.set(p[0])">{{ p[1] }}</div>
                }
              </div>
              <div class="fotos-comparar">
                <figure><img [src]="c.antes.url" alt="Foto de antes" /><figcaption>{{ fecha(c.fechaAntes) }}</figcaption></figure>
                <figure><img [src]="c.ahora.url" alt="Foto de ahora" /><figcaption>{{ fecha(c.fechaAhora) }}</figcaption></figure>
              </div>
            }
          }
        </div>
      </div>
    </div>

    @if (metricasDisponibles().length) {
      <div class="tarjeta" style="margin-top:18px;">
        <div class="grafica-cab">
          <span class="t"><app-icono nombre="tendencia" [tam]="17" /> Evolución · {{ metricaActiva()[1] }}</span>
          <span class="s">
            {{ serieActiva().length }} mediciones
            @if (cambioTotal(); as c) { · <b [class]="c.cls">{{ c.txt }} {{ metricaActiva()[2] }}</b> desde el inicio }
          </span>
        </div>
        <div class="filtros-grupo" style="margin-bottom:8px;">
          @for (m of metricasDisponibles(); track m[0]) {
            <div class="chip-filtro" [class.activo]="m[0] === metricaActiva()[0]" (click)="metrica.set(m[0])">{{ m[1] }}</div>
          }
        </div>
        <app-grafica-linea [puntos]="serieActiva()" [unidad]="metricaActiva()[2]" [titulo]="'Evolución de ' + metricaActiva()[1]"
          [meta]="metaActiva()" />
        <div style="font-size:12px;color:var(--tenue);margin-top:6px;">
          Pasa el dedo o el mouse por la gráfica para ver cada medición.
          @if (metaActiva() !== null) { La línea punteada es la meta del objetivo. }
        </div>
      </div>
    }

    @if (medidaFotos(); as mf) {
      <app-modal [titulo]="'Fotos · ' + fecha(mf.fecha)" ancho="640px" (cerrar)="medidaFotos.set(null)">
        <div class="fotos-slots">
          @for (p of posiciones; track p[0]) {
            @let f = fotoEn(mf.id, p[0]);
            <div class="foto-slot">
              <div class="foto-marco">
                @if (f?.url; as url) {
                  <a [href]="url" target="_blank" rel="noopener"><img [src]="url" [alt]="'Foto de ' + p[1]" /></a>
                } @else {
                  <app-icono nombre="camara" [tam]="28" />
                }
              </div>
              <div class="foto-pie">
                <b>{{ p[1] }}</b>
                <label class="btn btn-suave btn-mini">
                  {{ subiendo() === p[0] ? 'Subiendo…' : f ? 'Cambiar' : 'Subir' }}
                  <input type="file" accept="image/*" hidden [disabled]="subiendo() !== null" (change)="subirFoto(mf, p[0], $event)" />
                </label>
                @if (f) {
                  <button class="btn btn-fantasma btn-mini" style="color:var(--rojo);" [disabled]="subiendo() !== null" (click)="quitarFoto(f)">Quitar</button>
                }
              </div>
            </div>
          }
        </div>
        <div class="nota-info" style="margin-top:12px;">
          Las fotos son privadas: solo tú las ves. Se reducen antes de subirlas para que carguen rápido.
        </div>
        <ng-container pie>
          <button class="btn btn-primario" (click)="medidaFotos.set(null)">Listo</button>
        </ng-container>
      </app-modal>
    }

    @if (modal()) {
      <app-modal [titulo]="editando() ? 'Editar medición' : 'Nueva medición'" (cerrar)="modal.set(false)">
        <div class="form-grid">
          <div class="campo"><label>Fecha de medición</label><input type="date" [(ngModel)]="form.fecha" /></div>
          <div class="campo"><label>Peso de báscula ({{ u.uPeso() }})</label><input type="number" step="0.1" [placeholder]="u.metrico() ? 'Ej. 79.5' : 'Ej. 175'" [(ngModel)]="form.peso" /></div>
          <div class="campo"><label>% de grasa medido (opcional)</label><input type="number" step="0.1" min="2" max="70" placeholder="Vacío = se estima" title="Si lo mediste con báscula de bioimpedancia o plicómetro. Si lo dejas vacío, se estima con cuello, cintura y estatura." [(ngModel)]="form.grasa" /></div>
        </div>
        @for (g of gruposMedida; track g[0]) {
          <div class="titulo-seccion" style="margin:6px 0 2px;">{{ g[0] }} — {{ u.metrico() ? 'centímetros' : 'pulgadas' }}</div>
          <div class="form-grid">
            @for (z of g[1]; track z) {
              <div class="campo"><label>{{ etiqueta(z) }} ({{ u.uLargo() }})</label>
                <input type="number" step="0.1" [placeholder]="u.uLargo()" [(ngModel)]="form.zonas[z]" /></div>
            }
          </div>
        }
        <ng-container pie>
          <button class="btn btn-fantasma" (click)="modal.set(false)">Cancelar</button>
          <button class="btn btn-primario" (click)="guardar()" [disabled]="guardando()">{{ editando() ? 'Guardar cambios' : 'Guardar medición' }}</button>
        </ng-container>
      </app-modal>
    }
  `,
  styles: [`
    .fotos-slots { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    @media (max-width: 520px) { .fotos-slots { grid-template-columns: 1fr 1fr; } }
    .foto-marco { aspect-ratio: 3 / 4; border-radius: 10px; overflow: hidden; display: flex; align-items: center; justify-content: center;
      background: rgba(127, 127, 127, 0.12); color: var(--tenue); }
    .foto-marco a, .foto-marco img { display: block; width: 100%; height: 100%; }
    .foto-marco img { object-fit: cover; }
    .foto-pie { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 6px; font-size: 13px; }
    .foto-pie b { flex: 1 0 100%; }
    .fotos-comparar { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; max-width: 520px; }
    .fotos-comparar figure { margin: 0; }
    .fotos-comparar img { display: block; width: 100%; aspect-ratio: 3 / 4; object-fit: cover; border-radius: 10px; background: rgba(127, 127, 127, 0.12); }
    .fotos-comparar figcaption { font-size: 12px; color: var(--texto-suave); text-align: center; margin-top: 4px; }
    .n-fotos { font-size: 10px; font-weight: 800; margin-left: 2px; }
  `],
})
export class TabMedidas {
  readonly atleta = input.required<Atleta>();
  private readonly datos = inject(DatosService);
  private readonly ui = inject(UiService);
  private readonly pdf = inject(PdfService);
  private readonly auth = inject(AuthService);
  protected readonly u = inject(UnidadesService);
  private readonly fotosSrv = inject(FotosService);

  constructor() {
    // Recarga las fotos solo cuando cambia de atleta (no en cada guardado de su ficha).
    effect(() => {
      const id = this.atletaId();
      untracked(() => this.cargarFotos(id));
    });
  }

  protected readonly zonas = ZONAS;
  protected readonly gruposMedida = GRUPOS_MEDIDA;
  protected readonly etiqueta = etiquetaZona;
  protected readonly fecha = fmtFecha;
  protected readonly d = delta;
  protected dp(actual: unknown, anterior: unknown) { return deltaPeso(this.atleta(), actual, anterior); }
  /** Si el atleta quiere bajar de peso, que baje cualquier medida es avance (verde). */
  protected invertida(z: string) { return bajarEsBueno(this.atleta(), z); }

  protected readonly vistas: [VistaAvatar, string][] = [['frente', 'Frente'], ['lado', 'Lado'], ['espalda', 'Espalda']];
  protected readonly vista = signal<VistaAvatar>('frente');
  protected readonly vistaOpuesta = computed<VistaAvatar>(() => (this.vista() === 'espalda' ? 'frente' : 'espalda'));
  protected readonly avatar = computed(() => dibujarAvatar(this.atleta(), this.vista()));
  protected readonly miniAvatar = computed(() => dibujarAvatar(this.atleta(), this.vistaOpuesta(), 72));

  protected readonly ultima = computed(() => ultimaMedida(this.atleta()));
  protected readonly pendiente = computed(() => medicionPendiente(this.atleta()));
  protected readonly medidasDesc = computed(() => this.atleta().medidas.slice().reverse());
  /** Medición anterior a la fila i de la lista descendente. */
  protected anterior(i: number): Medida | undefined {
    return this.medidasDesc()[i + 1];
  }

  /* ---------- % de grasa corporal (fórmula de la Marina de EE. UU.) ---------- */
  protected readonly grasa = computed(() => lecturaGrasa(this.atleta(), this.ultima()));
  /** Cambio frente a la medición anterior en la que también se pudo calcular. */
  protected readonly cambioGrasa = computed(() => {
    const s = serieGrasa(this.atleta());
    return s.length >= 2 ? Math.round((s[s.length - 1].valor - s[s.length - 2].valor) * 10) / 10 : null;
  });

  /* ---------- Gráfica de evolución ---------- */
  protected readonly metrica = signal('peso');
  protected readonly metricasDisponibles = computed(() =>
    ([['peso', 'Peso', this.u.uPeso()]] as [string, string, string][])
      .concat([['grasa', '% de grasa', '%']])
      .concat(ZONAS.map((z) => [z[0], z[1], this.u.uLargo()] as [string, string, string]))
      .filter((m) => this.serie(m[0]).length >= 2),
  );
  /** El % de grasa no es una medida guardada: se calcula y no se convierte de unidades. */
  private serie(clave: string) {
    return clave === 'grasa' ? serieGrasa(this.atleta()) : serieMedida(this.atleta(), clave);
  }
  protected readonly metricaActiva = computed(() => {
    const disp = this.metricasDisponibles();
    return disp.find((m) => m[0] === this.metrica()) ?? disp[0];
  });
  protected readonly serieActiva = computed(() => {
    const clave = this.metricaActiva()[0];
    if (clave === 'grasa') return serieGrasa(this.atleta());
    return serieMedida(this.atleta(), clave).map((p) => ({ fecha: p.fecha, valor: this.u.valor(clave, p.valor)! }));
  });
  /** Meta del primer objetivo que sigue esta métrica (peso o zona). */
  protected readonly metaActiva = computed(() => {
    const clave = this.metricaActiva()[0];
    if (clave === 'grasa') return null;
    const ob = this.atleta().objetivos.find((o) => (clave === 'peso' ? o.tipo === 'peso' : o.tipo === 'zona' && o.zona === clave));
    return ob ? this.u.valor(clave, ob.valorObjetivo) : null;
  });
  protected readonly cambioTotal = computed(() => {
    const s = this.serieActiva();
    if (s.length < 2) return null;
    const clave = this.metricaActiva()[0];
    if (clave === 'peso') return this.dp(s[s.length - 1].valor, s[0].valor);
    return delta(s[s.length - 1].valor, s[0].valor, clave === 'grasa' || this.invertida(clave));
  });

/** % de grasa de una fila: el escrito a mano o el estimado. */
  protected pctGrasa(m: Medida) { return grasaDeMedida(this.atleta(), m); }
  protected readonly serieGrasaTotal = computed(() => serieGrasa(this.atleta()));

  /* ---------- Alta y edición de medición ---------- */
  protected readonly modal = signal(false);
  protected readonly guardando = signal(false);
  /** Medición que se está editando; null = nueva. */
  protected readonly editando = signal<Medida | null>(null);
  protected form: { fecha: string; peso: number | null; grasa: number | null; zonas: Record<string, number | null> } = { fecha: '', peso: null, grasa: null, zonas: {} };

  /** Sin argumento abre una medición nueva (precargada con la última); con una medición, la edita. */
  abrirModal(medida?: Medida) {
    const base = medida ?? this.ultima();
    const zonas: Record<string, number | null> = {};
    ZONAS.forEach(([z]) => (zonas[z] = base ? this.u.largo(base[z]) : null));
    this.form = {
      fecha: medida ? medida.fecha : hoyISO(),
      peso: base ? this.u.peso(base.peso) : null,
      grasa: base?.grasa ?? null,
      zonas,
    };
    this.editando.set(medida ?? null);
    this.modal.set(true);
  }

  async guardar() {
    if (!this.form.fecha) return this.ui.toast('Selecciona la fecha', 'err');
    const peso = this.u.aLb(this.form.peso);
    if (!peso) return this.ui.toast('Registra el peso de báscula', 'err');
    const grasa = this.form.grasa === null || (this.form.grasa as unknown) === '' ? null : Number(this.form.grasa);
    if (grasa !== null && (grasa < 2 || grasa > 70)) return this.ui.toast('El % de grasa debe estar entre 2 y 70', 'err');
    const m: Record<string, unknown> = { fecha: this.form.fecha, peso, grasa };
    ZONAS.forEach(([z]) => {
      const v = this.form.zonas[z];
      m[z] = this.u.aPulg(v);
    });
    this.guardando.set(true);
    try {
      const ed = this.editando();
      if (ed) await this.datos.actualizarMedida(this.atleta().id, ed.id, m as Omit<Medida, 'id'>);
      else await this.datos.agregarMedida(this.atleta().id, m as Omit<Medida, 'id'>);
      this.modal.set(false);
      this.ui.toast(ed ? 'Medición actualizada ✓' : 'Medición registrada ✓ El avatar se actualizó');
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.guardando.set(false);
    }
  }

  async eliminar(m: Medida) {
    const conFotos = this.fotosDe(m.id).length;
    const aviso = conFotos ? ` También se borrará${conFotos === 1 ? ' su foto' : 'n sus ' + conFotos + ' fotos'}.` : '';
    if (!(await this.ui.confirmar('Eliminar medición', 'Se borrará esta toma de medidas del historial.' + aviso))) return;
    try {
      await this.datos.eliminarMedida(this.atleta().id, m.id);
      this.fotos.update((l) => l.filter((f) => f.medidaId !== m.id));
      this.ui.toast('Medición eliminada');
    } catch (e) {
      this.ui.error(e);
    }
  }

  /* ---------- Fotos de progreso ---------- */
  protected readonly posiciones = POSICIONES_FOTO;
  private readonly atletaId = computed(() => this.atleta().id);
  protected readonly fotos = signal<FotoMedida[]>([]);
  /** false sin la migración 0018 o sin red: entonces no se muestra nada de fotos. */
  protected readonly fotosDisponibles = signal(false);
  protected readonly medidaFotos = signal<Medida | null>(null);
  protected readonly subiendo = signal<PosicionFoto | null>(null);
  protected readonly posicionComparar = signal<PosicionFoto>('frente');

  private async cargarFotos(atletaId: string) {
    try {
      const lista = await this.fotosSrv.listar(atletaId);
      if (this.atletaId() !== atletaId) return;
      this.fotos.set(lista);
      this.fotosDisponibles.set(true);
    } catch {
      if (this.atletaId() !== atletaId) return;
      this.fotos.set([]);
      this.fotosDisponibles.set(false);
    }
  }

  protected fotosDe(medidaId: string): FotoMedida[] {
    return this.fotos().filter((f) => f.medidaId === medidaId);
  }

  protected fotoEn(medidaId: string, posicion: PosicionFoto): FotoMedida | undefined {
    return this.fotos().find((f) => f.medidaId === medidaId && f.posicion === posicion);
  }

  private readonly comparaciones = computed(() =>
    POSICIONES_FOTO.map((p) => ({ p, c: antesYAhora(this.fotos(), this.atleta().medidas, p[0]) })).filter((x) => x.c !== null),
  );
  protected readonly posicionesConComparacion = computed(() => this.comparaciones().map((x) => x.p));
  /** Primera y última foto de la posición elegida (o de la primera posición que tenga dos). */
  protected readonly comparacion = computed(() => {
    const lista = this.comparaciones();
    const x = lista.find((y) => y.p[0] === this.posicionComparar()) ?? lista[0];
    return x ? { posicion: x.p[0], ...x.c! } : null;
  });

  async subirFoto(m: Medida, posicion: PosicionFoto, ev: Event) {
    const entrada = ev.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    entrada.value = '';
    if (!archivo) return;
    this.subiendo.set(posicion);
    try {
      const nueva = await this.fotosSrv.subir(this.atleta().id, m.id, posicion, archivo, this.fotoEn(m.id, posicion));
      this.fotos.update((l) => l.filter((f) => !(f.medidaId === m.id && f.posicion === posicion)).concat(nueva));
      this.ui.toast('Foto guardada ✓');
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.subiendo.set(null);
    }
  }

  async quitarFoto(f: FotoMedida) {
    if (!(await this.ui.confirmar('Quitar foto', 'Se borrará esta foto de la medición.'))) return;
    try {
      await this.fotosSrv.eliminar(f);
      this.fotos.update((l) => l.filter((x) => x.id !== f.id));
      this.ui.toast('Foto quitada');
    } catch (e) {
      this.ui.error(e);
    }
  }

  /* ---------- Exportar / compartir el progreso ---------- */
  async exportarPDF() {
    if (await this.pdf.progreso(this.atleta())) this.ui.toast('PDF de progreso descargado ✓');
    else this.ui.toast('Las dos últimas mediciones no tienen zonas en común', 'err');
  }

  resumenWhatsApp() {
    const a = this.atleta();
    const cmp = compararProgreso(a, this.u.sistema());
    if (!cmp) return this.ui.toast('Se necesitan al menos 2 mediciones para comparar', 'err');
    const emoji = { AVANCE: '✅', RETROCESO: '🔻', IGUAL: '➖', CAMBIO: 'ℹ️' };
    let t = `📊 *TU PROGRESO — ${a.nombre.toUpperCase()}*\n`;
    t += `${fmtFecha(cmp.ant.fecha)} → ${fmtFecha(cmp.act.fecha)} (${cmp.dias} días)\n\n`;
    cmp.filas.forEach((f) => {
      t += `${f.zona}: ${f.antes} → ${f.ahora} ${emoji[f.ev.texto]} ${f.delta === 0 ? '' : (f.delta > 0 ? '+' : '') + f.delta}\n`;
    });
    t += `\n*${cmp.avances} zona${cmp.avances === 1 ? '' : 's'} mejoraron · ${cmp.iguales} sin cambio · ${cmp.retros} retroceso${cmp.retros === 1 ? '' : 's'}*\n`;
    t += cmp.frase;
    const firma = this.auth.perfil()?.nombre;
    if (firma) t += '\n— ' + firma;
    if (!abrirWhatsApp(a, t)) this.ui.toast('Este atleta no tiene teléfono. Agrégalo en Editar', 'err');
  }

  async guardarFrecuencia(valor: string) {
    const frec = Math.max(5, Math.min(120, Number(valor) || 30));
    try {
      await this.datos.actualizarAtleta(this.atleta().id, { frecuenciaMedicion: frec });
      this.ui.toast('Recordatorio de medición actualizado ✓');
    } catch (e) {
      this.ui.error(e);
    }
  }
}
