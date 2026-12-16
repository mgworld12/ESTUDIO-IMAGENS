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

// ---- Acompanhar o movimento do objeto ----
const cinza = (d, n) => { const g = new Float32Array(n); for (let i = 0; i < n; i++) g[i] = d[4 * i] * 0.3 + d[4 * i + 1] * 0.59 + d[4 * i + 2] * 0.11; return g; };

// Procura quanto o objeto andou (dx, dy) do quadro anterior (da) para o novo (db): compara a luminosidade dos pixels do objeto
// da máscara antiga com a do quadro novo, de 2 em 2 px e depois refinando. Só devolve deslocamento se for claramente melhor que ficar parado.
export function estimarDeslocamento(da, db, ant, w, h, maxDesl = 16) {
  const n = w * h, ga = cinza(da, n), gb = cinza(db, n), pts = []; let obj = 0;
  for (let i = 0; i < n; i++) if (ant[i] >= 0.5) obj++;
  const passo = Math.max(3, Math.ceil(Math.sqrt(obj / 2500)));   // objetos grandes: menos pontos, para não demorar
  for (let y = 0; y < h; y += passo) for (let x = 0; x < w; x += passo) if (ant[y * w + x] >= 0.5) pts.push(y * w + x);
  if (pts.length < 30) return { dx: 0, dy: 0 };
  const custo = (dx, dy) => { let s = 0, c = 0; for (const p of pts) { const x = p % w + dx, y = (p - p % w) / w + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue; s += Math.abs(ga[p] - gb[y * w + x]); c++; } return c > pts.length * 0.6 ? s / c : Infinity; };
  const zero = custo(0, 0); let melhor = { c: zero, dx: 0, dy: 0 };
  for (let dy = -maxDesl; dy <= maxDesl; dy += 2) for (let dx = -maxDesl; dx <= maxDesl; dx += 2) { const c = custo(dx, dy); if (c < melhor.c) melhor = { c, dx, dy }; }
  const { dx: cx, dy: cy } = melhor; for (let dy = cy - 1; dy <= cy + 1; dy++) for (let dx = cx - 1; dx <= cx + 1; dx++) { const c = custo(dx, dy); if (c < melhor.c) melhor = { c, dx, dy }; }
  return melhor.c < zero * 0.9 ? { dx: melhor.dx, dy: melhor.dy } : { dx: 0, dy: 0 };
}

// Move a máscara em (dx, dy); o que sai da imagem some e as bordas se repetem.
export function deslocarMascara(m, w, h, dx, dy) {
  if (!dx && !dy) return m;
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[y * w + x] = m[Math.min(h - 1, Math.max(0, y - dy)) * w + Math.min(w - 1, Math.max(0, x - dx))];
  return o;
}
