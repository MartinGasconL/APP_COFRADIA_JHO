import { PartColorPipe } from '../part-color.pipe';
import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnDestroy, Output, QueryList, ViewChildren, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { CommonModule } from '@angular/common';
import { Parte, Song } from '../data.service';
import { etiquetasDePistas } from '../etiquetas-parte';

const ROW_H = 96, NODE_R = 7, PAD_T = 24;
const LBL_W = 220;      // ancho de una etiqueta, sin recortar títulos ni indicativos
const LBL_GAP = 12;     // separación nodo → su etiqueta
const LANE_GAP = 26;    // aire entre un carril y la etiqueta del carril de dentro (para la curva)
const COL_W = 2 * NODE_R + LBL_GAP + LBL_W + LANE_GAP; // ancho de una columna "carril + etiqueta"

type NodeKind = 'main' | 'branch-first' | 'branch-mid' | 'branch-last' | 'branch-single' | 'add';

interface GNode {
  key: string;
  x: number; y: number;
  color: string;
  kind: NodeKind;
  mainIndex?: number;
  ramaId?: string;
  partIndex?: number;
  part?: Parte;
  active?: boolean;   // nodo de rama: si la rama está activa
  shadowed?: boolean; // nodo principal sustituido por una rama activa
  lx: number;         // etiqueta: left px
  lw: number;         // etiqueta: ancho px
  lr: boolean;        // etiqueta alineada a la derecha (carriles a la izquierda de la línea)
}
interface GEdge { d: string; color: string; dim?: boolean }

@Component({
  selector: 'app-song-graph',
  imports: [PartColorPipe, CommonModule],
  template: `
@if (song.partes.length) {
@let g = build();
<div class="graph-scroll" tabindex="0" role="region" aria-label="Cronograma de partes. Desplázate horizontalmente para ver las ramas." [style.height.px]="g.h + 16">
<div class="graph" [style.height.px]="g.h" [style.width.px]="g.w">
  <svg [attr.width]="g.w" [attr.height]="g.h" class="graph-svg" #svg>
    @for (e of g.edges; track $index) {
      <path [attr.d]="e.d" [attr.stroke]="e.color | partColor" fill="none" stroke-width="3" stroke-linecap="round"
        [attr.opacity]="e.dim ? 0.28 : 0.85" [attr.stroke-dasharray]="e.dim ? '5 4' : null"/>
    }
    @if (snapY() !== null) {
      <line [attr.x1]="dragX()" [attr.y1]="dragY()" [attr.x2]="g.mainX" [attr.y2]="snapY()" stroke="var(--blue)" stroke-width="2" stroke-dasharray="4 3"/>
      <circle [attr.cx]="g.mainX" [attr.cy]="snapY()" r="12" fill="none" stroke="var(--blue)" stroke-width="2"/>
    }
    @if (insertGhost(); as ig) {
      <line [attr.x1]="g.mainX - 16" [attr.y1]="insertGapY(ig.index)" [attr.x2]="g.mainX + 16" [attr.y2]="insertGapY(ig.index)"
        stroke="var(--blue)" stroke-width="3" stroke-linecap="round"/>
      <circle [attr.cx]="g.mainX" [attr.cy]="insertGapY(ig.index)" r="4" fill="var(--blue)"/>
    }
    @for (n of g.nodes; track n.key) {
      @if (n.kind === 'add') {
        <circle class="g-hit" [attr.cx]="dragKey() === n.key ? dragX() : n.x" [attr.cy]="dragKey() === n.key ? dragY() : n.y" r="20" fill="transparent" (pointerdown)="down($event, n, true)"/>
        <circle class="g-node g-add"
          [attr.cx]="dragKey() === n.key ? dragX() : n.x"
          [attr.cy]="dragKey() === n.key ? dragY() : n.y"
          [attr.r]="dragKey() === n.key ? 10 : NODE_R + 1"
          fill="var(--card)" stroke="var(--blue)" stroke-width="2" stroke-dasharray="3 2" pointer-events="none"/>
        <path class="g-add-plus" [attr.transform]="'translate(' + (dragKey() === n.key ? dragX() : n.x) + ',' + (dragKey() === n.key ? dragY() : n.y) + ')'"
          d="M-4,0H4M0,-4V4" stroke="var(--blue)" stroke-width="2" stroke-linecap="round" pointer-events="none"/>
      } @else {
        <circle class="g-hit" [attr.cx]="dragKey() === n.key ? dragX() : n.x" [attr.cy]="dragKey() === n.key ? dragY() : n.y" r="20" fill="transparent" (pointerdown)="down($event, n, true)"/>
        <circle class="g-node"
          [attr.cx]="dragKey() === n.key ? dragX() : n.x"
          [attr.cy]="dragKey() === n.key ? dragY() : n.y"
          [attr.r]="dragKey() === n.key ? 9 : NODE_R"
          [attr.fill]="n.color | partColor" stroke="#fff" stroke-width="2.5"
          [attr.opacity]="(n.shadowed || n.active === false) ? 0.38 : 1" pointer-events="none"/>
      }
    }
  </svg>
  @for (n of g.nodes; track n.key) {
    <button #graphLabel type="button" class="graph-label" [attr.data-key]="n.key"
      [class.dim]="(dragKey() && dragKey() !== n.key) || n.shadowed || n.active === false"
      [class.is-add]="n.kind === 'add'"
      [class.ralign]="n.lr"
      [style.top.px]="n.y - 17" [style.left.px]="n.lx" [style.width.px]="n.lw"
      (pointerdown)="down($event, n, false)" (click)="keyboardActivate($event, n)">
      @if (n.kind === 'add') {
        <strong>＋ Añadir parte</strong>
        <small>Añade un nuevo fragmento a la canción</small>
      } @else if (n.part; as part) {
        <small>{{ fmt(part.start) }} — {{ fmt(part.end) }}</small>
        <strong>{{ part.name || 'Parte' }}</strong>
        <span class="graph-tags">
          @if (n.ramaId) {
            <em [class.tag-on]="n.active" [class.tag-off]="!n.active">{{ n.active ? 'en uso' : 'alternativa' }}</em>
          } @else if (n.shadowed) {
            <em class="tag-off">sustituida</em>
          }
          @for (tag of tags(part); track tag) { <em>{{ tag }}</em> }
          @if (part.question || part.answer) { <em class="pink">{{ part.question ? 'Pregunta' : 'Respuesta' }}</em> }
          @if (part.desfase) { <em class="tag-desfase">Desfase</em> }
        </span>
      }
    </button>
    @if (n.part; as part) {
      <button type="button" class="graph-more" [style.top.px]="n.y - 11" [style.left.px]="n.lx + n.lw - 36"
        [attr.aria-label]="'Opciones de ' + (part.name || 'la parte')" (click)="openMobileMenu($event, n)">···</button>
    }
  }
</div>
</div>
<div class="graph-mobile">
  @for (n of g.nodes; track n.key) {
    @if (n.mainIndex === 0) { <h3>Línea principal</h3> }
    @if (n.kind === 'branch-first' || n.kind === 'branch-single') {
      <h3>Rama alternativa <span>{{ n.active ? 'En uso' : 'Guardada' }}</span></h3>
      <p class="branch-origin">{{ branchOrigin(n) }}</p>
    }
    @if (n.part; as part) {
      <section class="mobile-node" [style.--part-color]="n.color | partColor" [class.shadowed]="n.shadowed || n.active === false">
        <button type="button" class="mobile-title" (click)="editPart.emit({ ramaId: n.ramaId ?? null, index: n.mainIndex ?? n.partIndex! })">
          <small>{{ fmt(part.start) }} — {{ fmt(part.end) }}</small>
          <strong>{{ part.name || 'Parte' }}</strong>
          <span class="graph-tags">
            @if (n.shadowed) { <em class="tag-off">Sustituida por alternativa</em> }
            @for (tag of tags(part); track tag) { <em>{{ tag }}</em> }
            @if (part.question || part.answer) { <em class="pink">{{ part.question ? 'Pregunta' : 'Respuesta' }}</em> }
            @if (part.desfase) { <em class="tag-desfase">Desfase</em> }
          </span>
        </button>
        <div class="mobile-actions">
          <button type="button" (click)="playPart.emit({ ramaId: n.ramaId ?? null, index: n.mainIndex ?? n.partIndex! })" [attr.aria-label]="'Escuchar ' + part.name">▶ Escuchar</button>
          <button type="button" (click)="openMobileMenu($event, n)" [attr.aria-label]="'Opciones de ' + part.name">Opciones ···</button>
        </div>
      </section>
    } @else {
      <button type="button" class="outline mobile-add" (click)="addPart.emit()">＋ Añadir parte</button>
    }
  }
</div>
<p class="graph-hint">Pulsa una parte para escucharla y «···» para ver sus opciones. En el ordenador también puedes arrastrar la bola para reordenar.</p>
}
  `,
  styles: [`
    :host{display:block;min-width:0;container-type:inline-size}
    .graph-scroll{overflow-x:auto;overflow-y:hidden;max-width:100%;margin:6px 0;scrollbar-color:var(--tint-border) var(--bg);scrollbar-width:thin;-webkit-overflow-scrolling:touch}
    .graph{position:relative;margin:0 auto}
    .graph-svg{display:block;touch-action:pan-y;overflow:visible}
    .g-node{pointer-events:none}
    .g-hit{cursor:grab;touch-action:none}
    .graph-more{position:absolute;z-index:2;width:28px;height:28px;padding:0;border:1px solid var(--border);border-radius:50%;background:var(--card);color:var(--blue);font-size:13px;font-weight:700;line-height:1;cursor:pointer}
    .graph-more:hover{background:var(--tint)}
    .graph-label{position:absolute;display:grid;gap:5px;text-align:left;border:1px solid var(--border);background:var(--card);padding:10px 42px 10px 12px;border-radius:9px;cursor:pointer;box-sizing:border-box;overflow-wrap:anywhere;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
    .graph-label.ralign{text-align:right}
    .graph-label.ralign .graph-tags{justify-content:flex-end}
    .graph-label:hover{background:var(--tint)}
    .graph-label.dim{opacity:.65}
    .graph-label.is-add{cursor:pointer}
    .graph-label.is-add strong{color:var(--blue)}
    .graph-label small{font-size:11px;color:var(--muted);line-height:1.5}
    .graph-label strong{font-size:13px;color:var(--ink);line-height:1.5}
    .graph-tags{display:flex;gap:4px;flex-wrap:wrap;margin-top:2px}
    .graph-tags em{font-size:10px;font-style:normal;line-height:1.5;font-weight:600;padding:2px 6px;border-radius:5px;background:var(--tint);color:var(--tint-ink)}
    .graph-tags .pink{background:#f3ded3;color:var(--color-brand-dark)}
    .graph-tags .tag-desfase{background:var(--color-yellow);color:#624516}
    .graph-tags .tag-on{background:#dcfce7!important;color:#15803d!important}
    .graph-tags .tag-off{background:#f1ede6!important;color:var(--muted)!important}
    .graph-hint{font-size:12px;line-height:1.7;color:var(--muted);margin:12px 0 0}
    .graph-mobile{display:none}
    .graph-mobile h3{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:20px 0 12px;color:var(--muted);font-size:13px;font-weight:600}
    .graph-mobile h3:first-child{margin-top:0}
    .graph-mobile h3 span{color:var(--blue);font-size:11px}
    .branch-origin{font-size:12px;color:var(--muted);margin:0 0 12px}
    .mobile-node{border:1px solid var(--border);border-left:3px solid var(--part-color);border-radius:9px;margin-bottom:12px;min-width:0;background:#fff}
    .mobile-node.shadowed{background:var(--bg)}
    .mobile-title{display:grid;gap:8px;width:100%;padding:14px 12px;text-align:left;background:none;border:0;border-radius:8px;color:var(--ink);overflow-wrap:anywhere}
    .mobile-title small{font-size:11px;color:var(--muted)}
    .mobile-title strong{font-size:14px;line-height:1.5}
    .mobile-actions{display:flex;justify-content:space-between;gap:8px;padding:4px 8px 8px}
    .mobile-actions button{min-height:36px;padding:8px;border:0;border-radius:7px;background:var(--tint);color:var(--blue);font-size:12px;font-weight:600}
    .mobile-add{width:100%;margin-top:8px}
    @container (max-width:640px){.graph-scroll,.graph-hint{display:none}.graph-mobile{display:block}}
  `],
})
export class SongGraph implements AfterViewInit, OnDestroy {
  @Input() song!: Song;
  @Output() editPart = new EventEmitter<{ ramaId: string | null; index: number | null }>();
  @Output() menu = new EventEmitter<{ ramaId: string | null; index: number; x: number; y: number }>();
  @Output() changed = new EventEmitter<void>();
  /** Toque en el nodo «＋»: añadir una parte al final. */
  @Output() addPart = new EventEmitter<void>();
  /** Nodo «＋» soltado sobre un hueco de la línea principal: insertar en este índice. */
  @Output() insertPart = new EventEmitter<{ index: number }>();
  /** Botón ▶ de un nodo: escuchar esa parte. */
  @Output() playPart = new EventEmitter<{ ramaId: string | null; index: number }>();

  tags = etiquetasDePistas;
  readonly NODE_R = NODE_R;

  dragKey = signal<string | null>(null);
  dragX = signal(0);
  dragY = signal(0);
  snapY = signal<number | null>(null);
  insertGhost = signal<{ y: number; index: number } | null>(null);

  private press?: {
    node: GNode; x0: number; y0: number; timer: number; fromNode: boolean;
    mode: 'idle' | 'reorder' | 'from' | 'to' | 'add' | 'menu'; svgTop: number;
  };
  private snapIndex: number | null = null;
  private mainNodesCache: GNode[] = [];
  private addNodeY = 0;
  @ViewChildren('graphLabel', { read: ElementRef }) private labels!: QueryList<ElementRef<HTMLElement>>;
  private labelHeights = signal<Record<string, number>>({});
  private observer?: ResizeObserver;
  private labelChanges?: Subscription;

  ngAfterViewInit() {
    this.observer = new ResizeObserver(entries => {
      const heights = { ...this.labelHeights() };
      let changed = false;
      for (const entry of entries) {
        const label = entry.target as HTMLElement;
        const key = label.dataset['key']!;
        const height = Math.ceil(label.getBoundingClientRect().height);
        if (heights[key] !== height) { heights[key] = height; changed = true; }
      }
      if (changed) this.labelHeights.set(heights);
    });
    const observe = () => {
      this.observer!.disconnect();
      this.labels.forEach(label => this.observer!.observe(label.nativeElement));
    };
    observe();
    this.labelChanges = this.labels.changes.subscribe(observe);
  }

  ngOnDestroy() {
    this.observer?.disconnect();
    this.labelChanges?.unsubscribe();
    this.end();
  }

  keyboardActivate(event: MouseEvent, node: GNode) {
    if (event.detail !== 0) return;
    if (node.kind === 'add') this.addPart.emit();
    else this.editPart.emit({ ramaId: node.ramaId ?? null, index: node.mainIndex ?? node.partIndex! });
  }

  branchOrigin(node: GNode) {
    const branch = this.song.ramas.find(r => r.id === node.ramaId);
    if (!branch) return '';
    const from = this.song.partes[branch.desde]?.name ?? 'Inicio';
    const to = this.song.partes[branch.hasta]?.name;
    return `Después de «${from}»${to ? `, vuelve a «${to}».` : ', hasta el final.'}`;
  }

  openMobileMenu(event: MouseEvent, node: GNode) {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.menu.emit({ ramaId: node.ramaId ?? null, index: node.mainIndex ?? node.partIndex!,
      x: Math.max(12, Math.min(rect.left, window.innerWidth - 280)),
      y: Math.max(12, Math.min(rect.bottom + 8, window.innerHeight - 340)) });
  }

  fmt(n: number) {
    return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
  }

  /** Y del hueco (entre nodos principales) donde caería una parte insertada en `index`. */
  insertGapY(index: number): number {
    const m = this.mainNodesCache;
    if (!m.length) return PAD_T;
    if (index <= 0) return Math.max(4, m[0].y - ROW_H / 2);
    if (index >= m.length) return (m[m.length - 1].y + this.addNodeY) / 2;
    return (m[index - 1].y + m[index].y) / 2;
  }

  private gapIndexAt(localY: number): number {
    let idx = 0;
    for (const m of this.mainNodesCache) { if (localY > m.y) idx++; else break; }
    return idx;
  }

  build() {
    const partes = this.song.partes, ramas = this.song.ramas ?? [];
    const N = partes.length;
    const nodes: GNode[] = [];

    const isActive = (r: { activa: boolean }) => r.activa !== false;
    /** nº de partes de la línea oficial que una rama sustituye (0 si solo se inserta). */
    const spanOf = (r: { desde: number; hasta: number }) => {
      const hastaIdx = r.hasta >= N ? N : r.hasta;
      return Math.max(0, hastaIdx - r.desde - 1);
    };

    // --- filas: las ramas más largas que su tramo empujan hacia abajo la reconciliación ---
    const extraBefore = new Array(N).fill(0);
    for (const rama of ramas) {
      if (rama.hasta >= N) continue;
      extraBefore[rama.hasta] += Math.max(0, rama.partes.length - spanOf(rama));
    }
    const mainRow: number[] = [];
    let row = 0;
    for (let mi = 0; mi < N; mi++) { row += extraBefore[mi] || 0; mainRow[mi] = row; row++; }
    const addRow = N ? mainRow[N - 1] + 1 : 0;

    const branchRows = new Map<string, number[]>();
    const extraCursor = new Array(N).fill(0);
    let bottomRow = addRow;
    for (const rama of ramas) {
      const S = spanOf(rama), bn = rama.partes.length;
      const openEnd = rama.hasta >= N;
      const rows: number[] = [];
      for (let bi = 0; bi < bn; bi++) {
        if (bi < S) rows.push(mainRow[rama.desde + 1 + bi]);
        else if (openEnd) rows.push(addRow + (bi - S));
        else {
          const base = mainRow[rama.hasta] - (extraBefore[rama.hasta] || 0) + extraCursor[rama.hasta];
          rows.push(base + (bi - S));
        }
      }
      if (!openEnd) extraCursor[rama.hasta] += Math.max(0, bn - S);
      branchRows.set(rama.id, rows);
      if (rows.length) bottomRow = Math.max(bottomRow, Math.max(...rows) + 1);
    }

    // Cada fila reserva la altura real de su etiqueta más alta, incluidas las ramas.
    // ResizeObserver vuelve a medir si cambian el título, las etiquetas o el tamaño del texto.
    const heights = this.labelHeights();
    const rowHeights = Array.from({ length: Math.max(bottomRow, addRow) + 1 }, () => ROW_H);
    const reserve = (r: number, key: string) => {
      rowHeights[r] = Math.max(rowHeights[r], (heights[key] ?? ROW_H) + 24);
    };
    partes.forEach((_, i) => reserve(mainRow[i], 'm' + i));
    ramas.forEach(rama => rama.partes.forEach((_, i) => reserve(branchRows.get(rama.id)![i], rama.id + '-' + i)));
    reserve(addRow, 'add');
    const rowPositions = [PAD_T + 17];
    for (let i = 1; i < rowHeights.length; i++) rowPositions[i] = rowPositions[i - 1] + rowHeights[i - 1];
    const rowY = (r: number) => rowPositions[r];

    // --- carriles: ramas con filas solapadas → carriles distintos, alternando izquierda/derecha ---
    const ramaLane = new Map<string, number>();
    const laneMaxRow: number[] = [];
    for (const rama of ramas) {
      const rs = branchRows.get(rama.id)!;
      if (!rs.length) { ramaLane.set(rama.id, 0); continue; }
      const lo = Math.min(...rs), hi = Math.max(...rs);
      let lane = 0;
      while (lane < laneMaxRow.length && laneMaxRow[lane] >= lo) lane++;
      ramaLane.set(rama.id, lane);
      laneMaxRow[lane] = hi;
    }
    let maxLeft = -1, maxRight = -1;
    for (const lane of ramaLane.values()) {
      if (lane % 2 === 0) maxLeft = Math.max(maxLeft, lane >> 1);
      else maxRight = Math.max(maxRight, lane >> 1);
    }

    // El conjunto completo se centra sin reservar columnas vacías a ambos lados.
    const sideExt = (maxDepth: number) => maxDepth < 0 ? 0 : LANE_GAP + maxDepth * COL_W + 2 * NODE_R + LBL_GAP + LBL_W;
    const leftExt = Math.max(sideExt(maxLeft), NODE_R + 16);
    const rightExt = (NODE_R + LBL_GAP + LBL_W) + sideExt(maxRight);
    const mx = leftExt + 8;
    const w = mx + rightExt + 8;
    const laneNodeX = (lane: number) => {
      const depth = lane >> 1;
      return lane % 2 === 0
        ? mx - LANE_GAP - depth * COL_W
        : mx + NODE_R + LBL_GAP + LBL_W + LANE_GAP + depth * COL_W;
    };
    const mainLabel = (x: number): [number, number, boolean] => [x + NODE_R + LBL_GAP, LBL_W, false];
    const laneLabel = (x: number, lane: number): [number, number, boolean] =>
      lane % 2 === 0 ? [x - NODE_R - LBL_GAP - LBL_W, LBL_W, true] : [x + NODE_R + LBL_GAP, LBL_W, false];

    // --- nodos ---
    partes.forEach((part, mi) => {
      const shadowed = ramas.some(r => isActive(r) && r.desde < mi && mi < r.hasta);
      const [lx, lw, lr] = mainLabel(mx);
      nodes.push({ key: 'm' + mi, x: mx, y: rowY(mainRow[mi]), color: part.color, kind: 'main', mainIndex: mi, part, shadowed, lx, lw, lr });
    });
    for (const rama of ramas) {
      const rs = branchRows.get(rama.id)!, last = rama.partes.length - 1;
      const lane = ramaLane.get(rama.id) ?? 0;
      const rx = laneNodeX(lane);
      const [lx, lw, lr] = laneLabel(rx, lane);
      rama.partes.forEach((bp, bi) => {
        const kind: NodeKind = rama.partes.length === 1 ? 'branch-single'
          : bi === 0 ? 'branch-first' : bi === last ? 'branch-last' : 'branch-mid';
        nodes.push({ key: rama.id + '-' + bi, x: rx, y: rowY(rs[bi]), color: bp.color, kind, ramaId: rama.id, partIndex: bi, part: bp, active: isActive(rama), lx, lw, lr });
      });
    }

    // --- aristas ---
    const edges: GEdge[] = [];
    if (N > 1) edges.push({ d: `M${mx},${rowY(mainRow[0])} L${mx},${rowY(mainRow[N - 1])}`, color: '#c9bdb2' });
    for (const rama of ramas) {
      const bnodes = nodes.filter(n => n.ramaId === rama.id);
      if (!bnodes.length) continue;
      const rx = bnodes[0].x;
      const col = rama.partes[0]?.color || '#910000';
      const dim = !isActive(rama);
      const dfrom = Math.max(0, Math.min(rama.desde, N - 1));
      const y0 = rowY(mainRow[dfrom]);
      const yFirst = bnodes[0].y, yLast = bnodes[bnodes.length - 1].y;
      edges.push({ d: `M${mx},${y0} C${mx},${(y0 + yFirst) / 2} ${rx},${(y0 + yFirst) / 2} ${rx},${yFirst}`, color: col, dim });
      if (bnodes.length > 1) edges.push({ d: `M${rx},${yFirst} L${rx},${yLast}`, color: col, dim });
      if (rama.hasta < N) {
        const ym = rowY(mainRow[rama.hasta]);
        edges.push({ d: `M${rx},${yLast} C${rx},${(yLast + ym) / 2} ${mx},${(yLast + ym) / 2} ${mx},${ym}`, color: col, dim });
      } else {
        edges.push({ d: `M${rx},${yLast} l0,18`, color: col, dim });
      }
    }

    this.mainNodesCache = nodes.filter(n => n.kind === 'main');

    const addY = rowY(addRow);
    this.addNodeY = addY;
    const [alx, alw, alr] = mainLabel(mx);
    nodes.push({ key: 'add', x: mx, y: addY, color: 'var(--blue)', kind: 'add', lx: alx, lw: alw, lr: alr });
    if (N) edges.push({ d: `M${mx},${rowY(mainRow[N - 1])} L${mx},${addY}`, color: '#d9cfc4' });

    return {
      nodes, edges, w, mainX: mx,
      h: rowY(Math.max(bottomRow, addRow)) + rowHeights[Math.max(bottomRow, addRow)] + PAD_T,
    };
  }

  /** `fromNode` = el gesto empezó en la bola (permite arrastrar). Desde el texto solo toque/menú. */
  down(e: PointerEvent, node: GNode, fromNode: boolean) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const isMouse = e.pointerType === 'mouse';
    e.stopPropagation();
    const svg = (e.currentTarget as Element).closest('.graph')!.querySelector('svg')!;
    const svgTop = svg.getBoundingClientRect().top;
    const listen = () => {
      window.addEventListener('pointermove', this.move);
      window.addEventListener('pointerup', this.up);
      window.addEventListener('pointercancel', this.up);
    };
    if (node.kind === 'add') {
      // desde la bola: arrastrar = insertar / toque = añadir. Desde el texto: solo toque = añadir.
      this.press = { node, x0: e.clientX, y0: e.clientY, svgTop, fromNode, mode: fromNode ? 'add' : 'idle', timer: 0 };
      listen();
      return;
    }
    this.press = {
      node, x0: e.clientX, y0: e.clientY, svgTop, fromNode, mode: 'idle',
      timer: window.setTimeout(() => {
        if (!this.press) return;
        // Arrastrar para reordenar es solo de ratón (escritorio): en táctil el dedo
        // se mueve al mantener pulsado y el gesto no llega a completarse nunca.
        // En móvil la pulsación larga siempre abre el menú (que lleva «Subir/Bajar»).
        if (isMouse && this.press.fromNode && node.kind !== 'add') {
          this.press.mode = node.kind === 'main' ? 'reorder'
            : (node.kind === 'branch-first' ? 'from' : 'to');
          this.dragKey.set(node.key);
          this.dragX.set(node.x); this.dragY.set(node.y);
        } else {
          // pulsación larga → menú (sin arrastre)
          this.press.mode = 'menu';
        }
      }, 300),
    };
    listen();
  }

  private move = (e: PointerEvent) => {
    const p = this.press;
    if (!p) return;
    const dist = Math.hypot(e.clientX - p.x0, e.clientY - p.y0);
    if (p.mode === 'idle' || p.mode === 'menu') {
      // moverse antes de que salte el arrastre/menú = está haciendo scroll → cancelar
      if (dist > 10) { clearTimeout(p.timer); this.end(); }
      return;
    }
    if (p.mode === 'add') {
      if (!p.fromNode) { if (dist > 10) { clearTimeout(p.timer); this.end(); } return; }
      if (dist <= 8 && !this.insertGhost()) return;
      e.preventDefault();
      const y = e.clientY - p.svgTop;
      this.dragKey.set('add');
      this.dragX.set(p.node.x);
      this.dragY.set(y);
      this.insertGhost.set({ y: Math.max(4, y), index: this.gapIndexAt(y) });
      return;
    }
    e.preventDefault();
    const localY = e.clientY - p.svgTop;
    this.dragX.set(p.node.x);
    this.dragY.set(localY);

    let best: GNode | null = null, bestD = Infinity;
    for (const m of this.mainNodesCache) {
      const d = Math.abs(m.y - localY);
      if (d < bestD) { bestD = d; best = m; }
    }
    if (p.mode === 'reorder') {
      this.snapIndex = best ? best.mainIndex! : 0;
      this.snapY.set(best ? best.y : null);
    } else if (p.mode === 'from') {
      this.snapIndex = best ? best.mainIndex! : 0;
      this.snapY.set(best ? best.y : null);
    } else {
      const lastMain = this.mainNodesCache[this.mainNodesCache.length - 1];
      if (lastMain && localY > (lastMain.y + this.addNodeY) / 2) {
        this.snapIndex = this.song.partes.length;
        this.snapY.set(this.addNodeY);
      } else {
        this.snapIndex = best ? best.mainIndex! : this.song.partes.length;
        this.snapY.set(best ? best.y : null);
      }
    }
  };

  private up = (e: PointerEvent) => {
    const p = this.press;
    const ghost = this.insertGhost();
    this.end();
    if (!p) return;
    if (p.mode === 'menu') { this.maybeMenu(p, e); return; }
    if (p.mode === 'add') {
      if (ghost) this.insertPart.emit({ index: ghost.index });
      else this.addPart.emit();
      return;
    }
    if (p.mode === 'idle') {
      if (p.node.kind === 'add') { this.addPart.emit(); return; }
      // toque simple = escuchar la parte; para editar, mantén pulsado → menú
      this.playPart.emit({
        ramaId: p.node.ramaId ?? null,
        index: p.node.kind === 'main' ? p.node.mainIndex! : p.node.partIndex!,
      });
      return;
    }
    const target = this.snapIndex;
    this.snapIndex = null;
    this.snapY.set(null);
    if (target === null) { this.maybeMenu(p, e); return; }

    if (p.mode === 'reorder') {
      const from = p.node.mainIndex!, to = Math.min(target, this.song.partes.length - 1);
      if (from !== to) {
        const arr = [...this.song.partes];
        const [m] = arr.splice(from, 1);
        arr.splice(to, 0, m);
        this.song.partes = arr;
        for (const r of this.song.ramas) {
          r.desde = this.remap(r.desde, from, to);
          r.hasta = this.remap(r.hasta, from, to);
        }
        this.changed.emit();
      } else {
        this.maybeMenu(p, e);
      }
    } else {
      const rama = this.song.ramas.find(r => r.id === p.node.ramaId);
      if (!rama) return;
      if (p.mode === 'from') {
        rama.desde = Math.max(0, Math.min(target, rama.hasta - 1));
      } else {
        rama.hasta = Math.max(rama.desde + 1, Math.min(target, this.song.partes.length));
      }
      this.changed.emit();
    }
  };

  private maybeMenu(p: NonNullable<typeof this.press>, e: PointerEvent) {
    this.menu.emit({
      ramaId: p.node.ramaId ?? null,
      index: p.node.kind === 'main' ? p.node.mainIndex! : p.node.partIndex!,
      x: Math.min(e.clientX, window.innerWidth - 210),
      y: Math.min(e.clientY, window.innerHeight - 170),
    });
  }

  private remap(v: number, from: number, to: number) {
    if (v === from) return to;
    if (from < to && v > from && v <= to) return v - 1;
    if (from > to && v >= to && v < from) return v + 1;
    return v;
  }

  private end() {
    if (this.press) clearTimeout(this.press.timer);
    window.removeEventListener('pointermove', this.move);
    window.removeEventListener('pointerup', this.up);
    window.removeEventListener('pointercancel', this.up);
    this.press = undefined;
    this.dragKey.set(null);
    this.snapY.set(null);
    this.insertGhost.set(null);
  }
}
