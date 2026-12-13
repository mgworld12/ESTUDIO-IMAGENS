import { distanciaGeodesica } from './mascara.js';

// Leva a máscara do quadro anterior (ant, 0 a 1) para o quadro novo. Longe da borda (a "raio" px) a máscara antiga vira semente de
// objeto ou de fundo; na faixa de dúvida, perto da borda, as cores do quadro novo decidem. Serve quando o objeto se move pouco entre quadros.
export function propagarMascara(ant, dados, w, h, raio = 8, nitidez = 10) {
  const n = w * h, obj = new Uint8Array(n), fun = new Uint8Array(n);
  for (let i = 0; i < n; i++) { if (ant[i] >= 0.5) obj[i] = 1; else fun[i] = 1; }
  const dFun = distanciaGeodesica(dados, w, h, fun, 0), dObj = distanciaGeodesica(dados, w, h, obj, 0), F = new Uint8Array(n), B = new Uint8Array(n); let nf = 0, nb = 0;
  for (let i = 0; i < n; i++) { if (obj[i] && dFun[i] >= raio) { F[i] = 1; nf++; } else if (fun[i] && dObj[i] >= raio) { B[i] = 1; nb++; } }
  if (!nf || !nb) return Float32Array.from(ant);   // objeto ou fundo pequeno demais para servir de semente: mantém a máscara
  const dF = distanciaGeodesica(dados, w, h, F), dB = distanciaGeodesica(dados, w, h, B), o = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (F[i]) o[i] = 1; else if (B[i]) o[i] = 0;
    else { const v = Math.min(1, Math.max(0, (dB[i] / (dF[i] + dB[i] + 1e-6) - 0.5) * nitidez + 0.5)); o[i] = 0.85 * v + 0.15 * ant[i]; }
  }
  return o;
}
export const areaMascara = m => { let s = 0; for (let i = 0; i < m.length; i++) if (m[i] >= 0.5) s++; return s / m.length; };
export const quantizar = m => Uint8Array.from(m, v => Math.round(v * 255));
export function redimensionarMascara(m, w, h, w2, h2) {   // interpolação simples, para quadros de tamanhos diferentes
  const o = new Float32Array(w2 * h2);
  for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) o[y * w2 + x] = m[Math.min(h - 1, Math.floor(y * h / h2)) * w + Math.min(w - 1, Math.floor(x * w / w2))];
  return o;
}
