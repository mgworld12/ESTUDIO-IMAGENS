// Máscaras de recorte: Float32Array de largura x altura, de 0 (fundo) a 1 (objeto).

// Desfoque de caixa (horizontal e vertical) com raio r em pixels: deixa a borda suave.
export function suavizar(m, w, h, r) {
  r = Math.round(r); if (r < 1) return m;
  const t = new Float32Array(m.length), o = new Float32Array(m.length), n = 2 * r + 1, cl = (v, max) => v < 0 ? 0 : v > max ? max : v;
  for (let y = 0; y < h; y++) {
    const l = y * w; let s = 0; for (let x = -r; x <= r; x++) s += m[l + cl(x, w - 1)];
    for (let x = 0; x < w; x++) { t[l + x] = s / n; s += m[l + cl(x + r + 1, w - 1)] - m[l + cl(x - r, w - 1)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0; for (let y = -r; y <= r; y++) s += t[cl(y, h - 1) * w + x];
    for (let y = 0; y < h; y++) { o[y * w + x] = s / n; s += t[cl(y + r + 1, h - 1) * w + x] - t[cl(y - r, h - 1) * w + x]; }
  }
  return o;
}

// ajuste de -1 (contrair o objeto) a 1 (expandir). 0 não muda nada.
export function ajustar(m, ajuste) {
  if (!ajuste) return m;
  const c = 0.5 - 0.35 * ajuste, o = new Float32Array(m.length);
  for (let i = 0; i < m.length; i++) { const v = (m[i] - c) * 8 + 0.5; o[i] = v < 0 ? 0 : v > 1 ? 1 : v; }
  return o;
}

// Pincel redondo com borda suave: alvo 1 restaura o objeto, alvo 0 apaga.
export function pincel(m, w, h, cx, cy, raio, alvo) {
  const x0 = Math.max(0, Math.floor(cx - raio)), x1 = Math.min(w - 1, Math.ceil(cx + raio)), y0 = Math.max(0, Math.floor(cy - raio)), y1 = Math.min(h - 1, Math.ceil(cy + raio));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d = Math.hypot(x - cx, y - cy); if (d > raio) continue;
    const peso = Math.min(1, 2 * (1 - d / raio)), i = y * w + x; m[i] += (alvo - m[i]) * peso;
  }
}

// ---- Remoção de fundo assistida ----
// Distância "geodésica": andar por cores parecidas custa pouco; atravessar uma borda de cor custa muito.
// sementes[i] = 1 marca os pontos de partida. k controla o peso da cor (0 = distância comum em linha reta).
export function distanciaGeodesica(dados, w, h, sementes, k = 0.4) {
  const n = w * h, d = new Float32Array(n).fill(Infinity);
  for (let i = 0; i < n; i++) if (sementes[i]) d[i] = 0;
  const passo = (i, j, len) => {
    let c = d[j] + len; if (k && c < d[i]) { const a = 4 * i, b = 4 * j, dr = dados[a] - dados[b], dg = dados[a + 1] - dados[b + 1], db = dados[a + 2] - dados[b + 2]; c = d[j] + len * (1 + k * Math.sqrt(dr * dr + dg * dg + db * db)); }
    if (c < d[i]) d[i] = c;
  };
  for (let rodada = 0; rodada < 2; rodada++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x > 0) passo(i, i - 1, 1); if (y > 0) { passo(i, i - w, 1); if (x > 0) passo(i, i - w - 1, 1.414); if (x < w - 1) passo(i, i - w + 1, 1.414); } }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (x < w - 1) passo(i, i + 1, 1); if (y < h - 1) { passo(i, i + w, 1); if (x < w - 1) passo(i, i + w + 1, 1.414); if (x > 0) passo(i, i + w - 1, 1.414); } }
  }
  return d;
}

// marks[i]: 1 = manter (verde), 2 = remover (vermelho). Só muda a máscara perto dos marcadores (até "alcance" px); o resto fica como estava.
export function aplicarMarcadores(mp, dados, w, h, marks, alcance, nitidez = 10) {
  const n = w * h, F = new Uint8Array(n), B = new Uint8Array(n), S = new Uint8Array(n); let nf = 0, nb = 0;
  for (let i = 0; i < n; i++) { if (marks[i] === 1) { F[i] = S[i] = 1; nf++; } else if (marks[i] === 2) { B[i] = S[i] = 1; nb++; } }
  if (!nf || !nb) throw new Error('Marque pelo menos um trecho para manter (verde) e um para remover (vermelho).');
  const dF = distanciaGeodesica(dados, w, h, F), dB = distanciaGeodesica(dados, w, h, B), dS = distanciaGeodesica(dados, w, h, S, 0), o = Float32Array.from(mp);
  for (let i = 0; i < n; i++) {
    if (dS[i] > alcance) continue;
    const v = Math.min(1, Math.max(0, (dB[i] / (dF[i] + dB[i] + 1e-6) - 0.5) * nitidez + 0.5)), peso = dS[i] < alcance * 0.7 ? 1 : (alcance - dS[i]) / (alcance * 0.3);
    o[i] = mp[i] + (v - mp[i]) * peso;
  }
  return o;
}

// Varinha mágica: pesos de 0 a 1 para os pixels com cor parecida com a do ponto clicado. tol de 0 a 100. contiguo = só a região ligada ao clique.
export function varinha(dados, w, h, x0, y0, tol, contiguo = true) {
  const n = w * h, o = new Float32Array(n), a0 = 4 * (y0 * w + x0), r0 = dados[a0], g0 = dados[a0 + 1], b0 = dados[a0 + 2], limite = tol * 4.41, macio = Math.max(1, limite * 0.35);
  const peso = i => { const a = 4 * i, d = Math.hypot(dados[a] - r0, dados[a + 1] - g0, dados[a + 2] - b0); return d <= limite ? 1 : d >= limite + macio ? 0 : 1 - (d - limite) / macio; };
  if (!contiguo) { for (let i = 0; i < n; i++) o[i] = peso(i); return o; }
  const vis = new Uint8Array(n), pilha = [y0 * w + x0]; vis[pilha[0]] = 1;
  while (pilha.length) {
    const i = pilha.pop(), p = peso(i); o[i] = p; if (p <= 0) continue;
    const x = i % w, y = (i - x) / w, viz = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
    for (const j of viz) if (j >= 0 && !vis[j]) { vis[j] = 1; pilha.push(j); }
  }
  return o;
}
