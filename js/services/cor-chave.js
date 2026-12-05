// Remover fundo por cor (cor-chave), com limpeza do "halo" das bordas. Altera d (RGBA de um quadro) no lugar.
// cor = [r, g, b]; tol 0-100 (o quanto a cor pode variar); suave 0-50 (largura da borda macia); ligado = só pixels ligados às bordas da imagem.
export function removerCorPixels(d, w, h, { cor, tol = 30, suave = 10, ligado = true, limpar = true }) {
  const n = w * h, t0 = tol * 4.41, t1 = t0 + Math.max(1, suave * 2.2), dentro = new Uint8Array(n);
  const dist = i => Math.hypot(d[4 * i] - cor[0], d[4 * i + 1] - cor[1], d[4 * i + 2] - cor[2]);
  if (ligado) {   // espalha a partir das bordas: o que for da mesma cor, mas estiver cercado pelo objeto, não é removido
    const pilha = [];
    const tenta = i => { if (!dentro[i] && dist(i) <= t1) { dentro[i] = 1; pilha.push(i); } };
    for (let x = 0; x < w; x++) { tenta(x); tenta((h - 1) * w + x); } for (let y = 0; y < h; y++) { tenta(y * w); tenta(y * w + w - 1); }
    while (pilha.length) { const i = pilha.pop(), x = i % w; if (x > 0) tenta(i - 1); if (x < w - 1) tenta(i + 1); if (i >= w) tenta(i - w); if (i < n - w) tenta(i + w); }
  } else for (let i = 0; i < n; i++) dentro[i] = dist(i) <= t1 ? 1 : 0;
  for (let i = 0; i < n; i++) {
    if (!dentro[i]) continue;
    const a = Math.min(1, Math.max(0, (dist(i) - t0) / (t1 - t0)));
    if (limpar && a > 0 && a < 1) for (let c = 0; c < 3; c++) d[4 * i + c] = Math.min(255, Math.max(0, (d[4 * i + c] - (1 - a) * cor[c]) / a));   // tira da borda a parte que veio da cor do fundo
    d[4 * i + 3] = Math.min(d[4 * i + 3], Math.round(a * 255));
  }
}
