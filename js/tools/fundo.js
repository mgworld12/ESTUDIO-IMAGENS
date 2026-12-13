import { ligarEntrada } from '../core/imagem.js';
import { codificar, baixar } from '../services/exportar.js';
import { segmentar, ampliarMascara, reduzirTrabalho, aplicarMascara, DOWNLOAD_MB } from '../services/fundo.js';
import { suavizar, ajustar, pincel, aplicarMarcadores, varinha } from '../services/mascara.js';
import { avisar } from '../utils/avisar.js';

const tela = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const PREV = { xadrez: null, claro: '#ffffff', escuro: '#1c1c1c', magenta: '#ff00ff', verde: '#00d060' };

export function montarFundo(raiz, deps = {}) {
  const segmenta = deps.segmentar || segmentar, amplia = deps.ampliar || ampliarMascara;
  const e = { suav: 2, exp: 0, ferr: 'nada', raio: 24, alcance: 40, tol: 30, contiguo: true, fundo: 'transp', cor: '#ffffff', fmt: 'png', original: false, prev: 'xadrez' };
  let orig = null, trab = null, dados = null, mw = 0, mh = 0, mp = null, mIA = null, marks = null, vz = 1, vx = 0, vy = 0, hist = [], fut = [], quadro = 0;
  raiz.innerHTML = `
  <div class="zona" id="zona"><p><strong>Arraste uma imagem para cá</strong>, cole com Ctrl+V ou escolha um arquivo.</p>
    <div class="acoes"><button type="button" class="primario" id="bArq">Escolher imagem</button></div><input id="arq" type="file" accept="image/*" hidden></div>
  <div class="editor larga" id="editor" hidden>
    <div class="previa"><div class="vp" id="vp"><canvas id="cv" aria-label="Prévia do recorte"></canvas><canvas id="ov" aria-hidden="true"></canvas></div>
      <div class="acoes"><button type="button" id="zm" aria-label="Diminuir o zoom">−</button><button type="button" id="zf">Ajustar</button><button type="button" id="zp" aria-label="Aumentar o zoom">+</button><span class="dica" id="zz">100%</span></div>
      <p class="dica" id="dica">Roda do mouse: zoom. Botão direito (ou ferramenta Mover): arrastar a imagem.</p></div>
    <form class="ctrl">
      <fieldset><legend>1. Começar</legend>
        <button type="button" class="primario" id="ia">Remover fundo com IA (baixa ${DOWNLOAD_MB} MB na primeira vez)</button>
        <button type="button" id="semia">Começar sem IA (nada removido)</button>
        <button type="button" id="doatual" hidden>Começar do recorte atual deste quadro</button>
        <progress id="bar" value="0" max="1" hidden></progress><p class="aviso" id="msg">A IA roda no seu navegador e nada é enviado a servidores. Ela é só um ponto de partida: depois você corrige com as ferramentas abaixo.</p></fieldset>
      <div class="ctrl" id="ajustes" hidden>
        <fieldset><legend>2. Corrigir</legend>
          <label><input type="radio" name="ferr" value="nada" checked> Mover</label>
          <label><input type="radio" name="ferr" value="apagar"> Pincel: apagar</label><label><input type="radio" name="ferr" value="restaurar"> Pincel: restaurar</label>
          <label><input type="radio" name="ferr" value="manter"> Marcador verde (manter)</label><label><input type="radio" name="ferr" value="remover"> Marcador vermelho (remover)</label>
          <label><input type="radio" name="ferr" value="varinha-rem"> Varinha: remover cor</label><label><input type="radio" name="ferr" value="varinha-man"> Varinha: manter cor</label>
          <label>Tamanho do pincel <input type="range" id="raio" min="4" max="120" value="24"></label>
          <label>Tolerância da varinha <input type="range" id="tol" min="2" max="100" value="30"></label>
          <label><input type="checkbox" id="cont" checked> Varinha só na região ligada ao clique</label>
          <label>Alcance dos marcadores <input type="range" id="alc" min="10" max="200" value="40"></label>
          <div class="acoes"><button type="button" id="aplm">Aplicar marcadores</button><button type="button" id="limm">Limpar marcadores</button></div>
          <p class="aviso">Marcadores: pinte um pouco de verde no que deve ficar e de vermelho no que deve sair, perto do erro, e clique em Aplicar. A mudança fica só ao redor das marcas. Funciona melhor quando as cores do objeto e do fundo são diferentes; se forem parecidas, use mais marcas e o pincel.</p>
          <div class="acoes"><button type="button" id="desf">Desfazer</button><button type="button" id="refaz">Refazer</button><button type="button" id="resetar">Voltar ao início</button></div></fieldset>
        <fieldset><legend>3. Bordas</legend>
          <label>Suavizar <input type="range" id="suav" min="0" max="12" value="2"></label>
          <label>Contrair / expandir <input type="range" id="exp" min="-1" max="1" step="0.05" value="0"></label></fieldset>
        <fieldset><legend>4. Conferir e salvar</legend>
          <label><input type="checkbox" id="orig"> Mostrar a imagem original</label>
          <label>Fundo da prévia <select id="prev"><option value="xadrez">Xadrez</option><option value="claro">Branco</option><option value="escuro">Escuro</option><option value="magenta">Magenta (mostra falhas)</option><option value="verde">Verde</option></select></label>
          <label><input type="radio" name="fundo" value="transp" checked> Salvar com fundo transparente</label><label><input type="radio" name="fundo" value="cor"> Salvar com cor <input type="color" id="cor" value="#ffffff"></label>
          <label>Formato <select id="fmt"><option value="png">PNG (com transparência)</option><option value="webp">WebP (com transparência)</option><option value="jpg">JPG (usa a cor de fundo)</option></select></label>
          <button type="button" class="primario" id="baixar">Baixar</button><button type="button" class="primario" id="usar" hidden>Usar este recorte</button></fieldset></div>
      <button type="button" id="trocar">Trocar imagem</button><button type="button" id="cancelarM" hidden>Cancelar</button>
    </form></div>`;
  const $ = s => raiz.querySelector(s), vp = $('#vp'), cv = $('#cv'), ov = $('#ov'), cx = cv.getContext('2d'), ox = ov.getContext('2d'), arq = $('#arq');
  $('form').onsubmit = ev => ev.preventDefault(); $('#bArq').onclick = $('#trocar').onclick = () => arq.click();
  const msg = t => { $('#msg').textContent = t; };

  // ---- vista: zoom e deslocamento ----
  const larg = () => vp.clientWidth || 600, alt = () => vp.clientHeight || 400;
  const aplicarVista = () => { for (const c of [cv, ov]) c.style.transform = `translate(${vx}px,${vy}px) scale(${vz})`; vp.classList.toggle('pix', vz > 3); $('#zz').textContent = Math.round(vz * 100) + '%'; };
  function ajustarVista() { const s = Math.min(larg() / mw, alt() / mh); for (const c of [cv, ov]) { c.style.width = mw * s + 'px'; c.style.height = mh * s + 'px'; } vz = 1; vx = (larg() - mw * s) / 2; vy = (alt() - mh * s) / 2; aplicarVista(); }
  function zoomar(k, px, py) { const nz = Math.min(16, Math.max(1, vz * k)); if (nz === vz) return; k = nz / vz; vx = px - (px - vx) * k; vy = py - (py - vy) * k; vz = nz; if (vz === 1) ajustarVista(); else aplicarVista(); }
  $('#zp').onclick = () => zoomar(1.5, larg() / 2, alt() / 2); $('#zm').onclick = () => zoomar(1 / 1.5, larg() / 2, alt() / 2); $('#zf').onclick = ajustarVista;
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (trab && vz === 1) ajustarVista(); }).observe(vp);

  // ---- máscara: bordas, desenho e histórico ----
  const alfa = () => suavizar(ajustar(mp, e.exp), mw, mh, e.suav);
  function desenhar() {
    cx.clearRect(0, 0, mw, mh);
    if (!mp || e.original) { cx.drawImage(trab, 0, 0); return; }
    const a = alfa(), d = new Uint8ClampedArray(dados);
    for (let i = 0; i < a.length; i++) d[4 * i + 3] = Math.round(d[4 * i + 3] * a[i]);
    const t = tela(mw, mh); t.getContext('2d').putImageData(new ImageData(d, mw, mh), 0, 0);
    const fundo = e.fundo === 'cor' ? e.cor : PREV[e.prev]; if (fundo) { cx.fillStyle = fundo; cx.fillRect(0, 0, mw, mh); }
    cx.drawImage(t, 0, 0);
  }
  const agendar = () => { if (!quadro) quadro = requestAnimationFrame(() => { quadro = 0; desenhar(); }); };
  const snap = () => { hist.push(Float32Array.from(mp)); if (hist.length > 12) hist.shift(); fut = []; };
  $('#desf').onclick = () => { if (!hist.length) return avisar('Nada para desfazer.', 'ok'); fut.push(Float32Array.from(mp)); mp = hist.pop(); agendar(); };
  $('#refaz').onclick = () => { if (!fut.length) return avisar('Nada para refazer.', 'ok'); hist.push(Float32Array.from(mp)); mp = fut.pop(); agendar(); };
  $('#resetar').onclick = () => { if (mIA) { snap(); mp = Float32Array.from(mIA); limparMarcas(); agendar(); } };

  function iniciou(texto) {
    $('#ajustes').hidden = false; $('#ia').textContent = 'Refazer com a IA'; marks = new Uint8Array(mw * mh); hist = []; fut = []; ox.clearRect(0, 0, mw, mh); msg(texto); desenhar();
  }
  async function iaClick() {
    $('#ia').disabled = $('#semia').disabled = true; $('#bar').hidden = false; $('#bar').value = 0;
    try {
      const m320 = await segmenta(trab, (rotulo, lido, total) => { $('#bar').value = lido / total; msg(`Baixando ${rotulo}… ${(lido / 1048576).toFixed(1)} de ${(total / 1048576).toFixed(1)} MB`); });
      msg('Recortando…'); await new Promise(r => setTimeout(r));
      mIA = amplia(m320, mw, mh); mp = Float32Array.from(mIA); iniciou('Pronto. A IA erra em cabelos, pelos e objetos finos: use o zoom e as ferramentas de correção.');
    } catch (err) { msg(''); avisar(err.message, 'erro'); }
    finally { $('#ia').disabled = $('#semia').disabled = false; $('#bar').hidden = true; }
  }
  $('#ia').onclick = iaClick;
  $('#doatual').onclick = () => { const m = deps.mascaraInicial; if (!m || m.length !== mw * mh) return avisar('O recorte atual não combina com o tamanho desta imagem.', 'erro'); mIA = Float32Array.from(m, v => v / 255); mp = Float32Array.from(mIA); iniciou('Recorte atual carregado. Corrija com os marcadores e o pincel.'); };
  $('#semia').onclick = () => { mIA = new Float32Array(mw * mh).fill(1); mp = Float32Array.from(mIA); iniciou('Nada foi removido ainda. Use a varinha para tirar o fundo por cor, ou os marcadores e o pincel.'); };

  // ---- ferramentas ----
  const ligar = (id, fn) => $('#' + id).addEventListener('input', ev => { fn(ev.target); agendar(); });
  ligar('suav', t => { e.suav = +t.value; }); ligar('exp', t => { e.exp = +t.value; }); ligar('raio', t => { e.raio = +t.value; }); ligar('tol', t => { e.tol = +t.value; }); ligar('alc', t => { e.alcance = +t.value; });
  ligar('cont', t => { e.contiguo = t.checked; }); ligar('orig', t => { e.original = t.checked; }); ligar('prev', t => { e.prev = t.value; });
  ligar('cor', t => { e.cor = t.value; e.fundo = 'cor'; raiz.querySelector('[name=fundo][value=cor]').checked = true; });
  raiz.querySelectorAll('[name=ferr]').forEach(r => r.onchange = () => { e.ferr = r.value; vp.style.cursor = e.ferr === 'nada' ? 'grab' : 'crosshair'; });
  raiz.querySelectorAll('[name=fundo]').forEach(r => r.onchange = () => { e.fundo = r.value; agendar(); });
  $('#fmt').onchange = ev => { e.fmt = ev.target.value; };

  const pos = ev => { const r = cv.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width * mw, (ev.clientY - r.top) / r.height * mh, mw / r.width]; };   // x, y e quantos px da máscara vale 1 px da tela
  function limparMarcas() { if (marks) marks.fill(0); ox.clearRect(0, 0, mw, mh); }
  function marcar(ev) {
    const [x, y, k] = pos(ev), r = e.raio * k, v = e.ferr === 'manter' ? 1 : 2;
    for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(mh - 1, Math.ceil(y + r)); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(mw - 1, Math.ceil(x + r)); i++) if (Math.hypot(i - x, j - y) <= r) marks[j * mw + i] = v;
    ox.fillStyle = v === 1 ? 'rgba(0,200,80,.6)' : 'rgba(230,40,40,.6)'; ox.beginPath(); ox.arc(x, y, r, 0, 7); ox.fill();
  }
  function usarVarinha(ev) {
    const [x, y] = pos(ev), ix = Math.floor(x), iy = Math.floor(y); if (ix < 0 || iy < 0 || ix >= mw || iy >= mh) return;
    const o = varinha(dados, mw, mh, ix, iy, e.tol, e.contiguo); snap();
    if (e.ferr === 'varinha-rem') for (let i = 0; i < o.length; i++) mp[i] *= 1 - o[i]; else for (let i = 0; i < o.length; i++) mp[i] += (1 - mp[i]) * o[i];
    agendar();
  }
  let modo = '', ult = [0, 0];
  vp.onpointerdown = ev => {
    if (!mp || e.original) return; vp.setPointerCapture?.(ev.pointerId); ult = [ev.clientX, ev.clientY];
    modo = ev.button === 2 || e.ferr === 'nada' ? 'mover' : e.ferr;
    if (modo === 'apagar' || modo === 'restaurar') { snap(); const [x, y, k] = pos(ev); pincel(mp, mw, mh, x, y, e.raio * k, modo === 'restaurar' ? 1 : 0); agendar(); }
    else if (modo === 'manter' || modo === 'remover') marcar(ev); else if (modo.startsWith('varinha')) { usarVarinha(ev); modo = ''; }
  };
  vp.onpointermove = ev => {
    if (!modo) return;
    if (modo === 'mover') { vx += ev.clientX - ult[0]; vy += ev.clientY - ult[1]; aplicarVista(); }
    else if (modo === 'apagar' || modo === 'restaurar') { const [x, y, k] = pos(ev); pincel(mp, mw, mh, x, y, e.raio * k, modo === 'restaurar' ? 1 : 0); agendar(); }
    else if (modo === 'manter' || modo === 'remover') marcar(ev);
    ult = [ev.clientX, ev.clientY];
  };
  vp.onpointerup = vp.onpointercancel = () => { modo = ''; };
  vp.onwheel = ev => { ev.preventDefault(); const r = vp.getBoundingClientRect(); zoomar(ev.deltaY < 0 ? 1.25 : 0.8, ev.clientX - r.left, ev.clientY - r.top); };
  vp.oncontextmenu = ev => ev.preventDefault();
  $('#limm').onclick = limparMarcas;
  $('#aplm').onclick = async () => {
    try { msg('Calculando…'); await new Promise(r => setTimeout(r)); const novo = aplicarMarcadores(mp, dados, mw, mh, marks, e.alcance); snap(); mp = novo; limparMarcas(); msg('Marcadores aplicados. Se não ficou bom, use Desfazer e marque mais perto da borda.'); agendar(); }
    catch (err) { msg(''); avisar(err.message, 'erro'); }
  };

  // ---- saída ----
  async function compor(comFundo) {
    const rec = aplicarMascara(orig, alfa(), mw, mh);
    if (!comFundo) return rec;
    const fim = tela(rec.width, rec.height), fx = fim.getContext('2d'); fx.fillStyle = e.cor; fx.fillRect(0, 0, fim.width, fim.height); fx.drawImage(rec, 0, 0);
    return fim;
  }
  const erroTela = err => avisar(/memory|size|alloc/i.test(err.message) ? 'Imagem grande demais para este navegador.' : err.message, 'erro');
  $('#baixar').onclick = async () => { try { baixar(await codificar(await compor(e.fundo === 'cor' || e.fmt === 'jpg'), e.fmt, 0.95), `sem-fundo.${e.fmt}`); avisar('Imagem baixada.', 'ok'); } catch (err) { erroTela(err); } };
  $('#usar').onclick = async () => { try { const c = await compor(false); c.mascaraInfo = { alfa: Uint8Array.from(alfa(), v => Math.round(v * 255)), w: mw, h: mh }; deps.aoUsar(c); } catch (err) { erroTela(err); } };   // modo janela: devolve o recorte transparente
  $('#cancelarM').onclick = () => deps.aoCancelar?.();

  function carregarImagem(bmp) {
    orig = bmp; ({ c: trab, w: mw, h: mh } = reduzirTrabalho(bmp)); dados = trab.getContext('2d').getImageData(0, 0, mw, mh).data;
    cv.width = ov.width = mw; cv.height = ov.height = mh; mp = mIA = null; marks = null; hist = []; fut = [];
    $('#ajustes').hidden = true; $('#ia').textContent = `Remover fundo com IA (baixa ${DOWNLOAD_MB} MB na primeira vez)`; msg('A IA roda no seu navegador e nada é enviado a servidores. Ela é só um ponto de partida: depois você corrige com as ferramentas abaixo.');
    $('#zona').hidden = true; $('#editor').hidden = false; ajustarVista(); desenhar();
  }
  if (deps.inicial) {   // aberto por outra ferramenta: sem escolha de arquivo nem download
    $('#baixar').hidden = $('#trocar').hidden = true; $('#usar').hidden = $('#cancelarM').hidden = false;
    $('#doatual').hidden = !deps.mascaraInicial; carregarImagem(deps.inicial);
  } else ligarEntrada(raiz, [arq], carregarImagem);
}
