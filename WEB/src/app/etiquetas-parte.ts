import { Parte, ParteTrack, TRACKS, TRACK_SHORT } from './data.service';

export function jefesDe(t: ParteTrack) {
  if (t.jefeTambores && t.jefeBombos) return ' · jefes de tambores y bombos';
  if (t.jefeTambores) return ' · jefe de tambores';
  if (t.jefeBombos) return ' · jefe de bombos';
  return '';
}

export function etiquetasDePistas(part: Parte) {
  const conNombre = (t: ParteTrack) => TRACK_SHORT[t.track] + jefesDe(t);
  const todas = TRACKS.every(t => part.tracks.some(pt => pt.track === t));
  if (!todas) return part.tracks.map(conNombre);
  return ['Todas las pistas', ...part.tracks.filter(t => t.jefeTambores || t.jefeBombos).map(conNombre)];
}
