import { recortarFundo } from '../core/recorte.js';
import { reduzirTrabalho, aplicarMascara } from '../services/fundo.js';
import { suavizar } from '../services/mascara.js';
import { propagarMascara, areaMascara, quantizar, redimensionarMascara, estimarDeslocamento, deslocarMascara } from '../services/propagar.js';
import { avisar } from '../utils/avisar.js';

// Fundo transparente por quadros: recorta bem um quadro-chave no editor assistido e leva a máscara para os outros quadros.
export function montarFundoQuadros(c) {
  const det = document.createElement('details');
  det.innerHTML = `<summary>Fundo transparente por quadros (assistido, para animações e vídeos)</summary>
    <p class="aviso">1) Escolha um quadro e clique em “Recortar este quadro”: ele abre o editor com IA, marcadores, varinha e pincel. 2) Clique em “Propagar”: o programa acompanha o movimento do objeto e leva a máscara para os outros quadros, ajustando a borda pelas cores de cada um. 3) Confira os quadros indicados como suspeitos, corrija um deles do mesmo jeito e propague de novo a partir dele. Faça o recorte do fundo <b>por último</b>: girar, recortar ou ajustar cor depois disso apaga o que foi recortado e obriga a refazer.</p>
    <div class="acoes"><button type="button" data-a="chave">Recortar este quadro…</button></div>
    <label>Movimento máximo entre quadros <input type="range" id="pf-r" min="4" max="60" value="16"> <output id="pf-ro">16 px</output></label>
    <div class="acoes"><button type="button" data-a="ant">← Propagar para os anteriores</button><button type="button" data-a="seg">Propagar para os seguintes →</button></div>
    <p class="aviso" id="pf-msg"></p>`;
  const alvo = c.raiz.querySelector('#quadros').closest('fieldset'); (c.raiz.querySelector('#quadros').closest('fieldset').nextElementSibling?.tagName === 'DETAILS' ? alvo.nextElementSibling : alvo).after(det);
  const $ = s => det.querySelector(s), msg = t => { $('#pf-msg').textContent = t; };
  $('#pf-r').oninput = () => { $('#pf-ro').textContent = $('#pf-r').value + ' px'; };
  const chave = () => c.sel.size === 1 ? [...c.sel][0] : c.atual();

  async function recortarChave() {
    const fr = c.frames(); if (!fr.length) return; const i = chave(), f = fr[i], orig = f.orig || f.img;
    const r = await recortarFundo(orig, { mascaraInicial: f.mascara || null }); if (!r) return;
    const novo = fr.map(x => ({ ...x })); novo[i] = { ...f, orig, img: r, mascara: r.mascaraInfo.alfa, mw: r.mascaraInfo.w, mh: r.mascaraInfo.h };
    c.salvarHist(); c.definir(novo, true); c.transparente(); msg(`Quadro ${i + 1} recortado. Agora propague para os outros quadros.`);
  }
  async function propagar(dir) {
    const fr = c.frames(), i0 = chave(), f0 = fr[i0];
    if (!f0 || !f0.mascara) return avisar('Primeiro recorte o quadro-chave com “Recortar este quadro…”.', 'erro');
    const busca = +$('#pf-r').value, novo = fr.map(x => ({ ...x })), suspeitos = [], t0 = reduzirTrabalho(f0.orig || f0.img);
    let ant = Float32Array.from(f0.mascara, v => v / 255), w = f0.mw, h = f0.mh, feitos = 0, dAnt = t0.c.getContext('2d').getImageData(0, 0, t0.w, t0.h).data;
    const total = dir > 0 ? fr.length - 1 - i0 : i0; if (!total) return avisar('Não há quadros nessa direção.', 'erro');
    for (let j = i0 + dir; j >= 0 && j < novo.length; j += dir) {
      if (c.cancelado()) throw new Error('Cancelado.');
      const orig = novo[j].orig || novo[j].img, t = reduzirTrabalho(orig);
      if (t.w !== w || t.h !== h) { ant = redimensionarMascara(ant, w, h, t.w, t.h); w = t.w; h = t.h; }
      const d = t.c.getContext('2d').getImageData(0, 0, w, h).data, mov = dAnt.length === d.length ? estimarDeslocamento(dAnt, d, ant, w, h, busca) : { dx: 0, dy: 0 };
      ant = deslocarMascara(ant, w, h, mov.dx, mov.dy);   // leva a máscara para onde o objeto foi
      const nova = propagarMascara(ant, d, w, h, 6), a0 = areaMascara(ant), a1 = areaMascara(nova); dAnt = d;
      if (a1 < 0.01 || a1 > 0.99 || Math.abs(a1 - a0) > 0.35 * Math.max(a0, 0.02)) suspeitos.push(j + 1);
      novo[j] = { ...novo[j], orig, mascara: quantizar(nova), mw: w, mh: h, img: aplicarMascara(orig, suavizar(nova, w, h, 1), w, h) };
      ant = nova; c.progresso(`Propagando… quadro ${++feitos} de ${total}`); await new Promise(r => setTimeout(r));
    }
    c.salvarHist(); c.definir(novo, true); c.transparente(); c.progresso('');
    msg(suspeitos.length ? `Pronto: ${total} quadros. Confira estes, onde o recorte mudou muito: ${suspeitos.slice(0, 20).join(', ')}${suspeitos.length > 20 ? '…' : ''}.` : `Pronto: ${total} quadros. Confira a animação sobre um fundo escuro.`);
  }
  const rodar = async fn => { c.zerarCancelar(); c.ocupar(true); try { await fn(); } catch (err) { c.progresso(''); avisar(err.message, err.message === 'Cancelado.' ? 'ok' : 'erro'); } finally { c.ocupar(false); } };
  det.onclick = ev => { const b = ev.target.closest('button[data-a]'); if (!b) return; const a = b.dataset.a; if (a === 'chave') recortarChave(); else rodar(() => propagar(a === 'seg' ? 1 : -1)); };
}
