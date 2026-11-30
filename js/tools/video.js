import { baixar } from '../services/exportar.js';
import * as VE from '../services/video-editar.js';
import { avisar } from '../utils/avisar.js';

const kb = b => b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1) + ' MB';

export function montarVideoEdicao(raiz, deps = {}) {
  const V = { inspecionar: VE.inspecionar, editar: VE.editar, ...deps };
  let info = null, urlOrig = '', urlSaida = '', ctl = null;
  raiz.innerHTML = `
  <div class="zona" id="zona"><p><strong>Arraste um vídeo curto para cá</strong> ou escolha o arquivo (MP4, MOV, WebM ou MKV).</p>
    <div class="acoes"><button type="button" class="primario" id="bArq">Escolher vídeo</button></div><input id="arq" type="file" accept="video/*" hidden></div>
  <div class="editor" id="editor" hidden>
    <div class="previa"><div class="moldura"><video id="vo" controls muted playsinline></video><div id="rec" class="recorte" hidden></div></div>
      <p class="dica" id="vinfo"></p><div id="res" hidden><p class="dica">Resultado:</p><video id="vs" controls muted playsinline></video></div></div>
    <form class="ctrl">
      <label>Início <input type="number" id="vi" min="0" step="0.1" value="0"> s <button type="button" id="vi2">Usar a posição atual</button></label>
      <label>Fim <input type="number" id="vf" min="0.1" step="0.1" value="5"> s <button type="button" id="vf2">Usar a posição atual</button></label>
      <label>Recortar bordas (%) esq. <input type="number" id="ce" min="0" max="90" value="0"> dir. <input type="number" id="cd" min="0" max="90" value="0"> topo <input type="number" id="ct" min="0" max="90" value="0"> base <input type="number" id="cb" min="0" max="90" value="0"></label>
      <label>Girar <select id="gi"><option value="0">Não girar</option><option value="90">90° para a direita</option><option value="180">180°</option><option value="270">90° para a esquerda</option></select></label>
      <label>Largura <select id="la"><option value="0">Original</option><option>1280</option><option>960</option><option>720</option><option>480</option><option>320</option></select> px</label>
      <label>Qualidade <select id="qu"><option value="alta">Alta</option><option value="media" selected>Média</option><option value="baixa">Baixa (menor arquivo)</option></select></label>
      <label><input type="checkbox" id="au" checked> Manter o áudio</label>
      <label><input type="checkbox" id="ex"> Corte exato (recodifica o vídeo; mais lento)</label>
      <p class="aviso" id="modo"></p>
      <div class="acoes"><button type="button" class="primario" id="salvar">Salvar vídeo editado</button><button type="button" id="cancel" hidden>Cancelar</button><button type="button" id="outro">Trocar vídeo</button></div>
      <progress id="barra" value="0" max="1" hidden></progress><p class="aviso" id="msg"></p>
    </form></div>`;
  const $ = s => raiz.querySelector(s), vo = $('#vo'), num = id => +$('#' + id).value || 0;
  $('form').onsubmit = ev => ev.preventDefault(); $('#bArq').onclick = $('#outro').onclick = () => $('#arq').click();

  const plano = () => VE.planejar({ w: info.w, h: info.h, duracao: info.duracao, ini: Math.max(0, num('vi')), fim: num('vf'), margens: { e: num('ce'), d: num('cd'), t: num('ct'), b: num('cb') }, girar: num('gi'), largura: num('la'), semAudio: !$('#au').checked, exato: $('#ex').checked });
  function atualizar() {
    if (!info) return; const p = plano();
    $('#modo').textContent = p.erro || (p.recodifica ? `Vai recodificar o vídeo (mais lento e com pequena perda). Saída: ${p.saida[0]} × ${p.saida[1]} px, ${p.dur.toFixed(1)} s.` : `Só corta o trecho, sem recodificar: rápido e sem perda (o corte pode começar um pouco antes, no quadro-chave mais próximo). ${p.dur.toFixed(1)} s.`);
    $('#modo').classList.toggle('alerta', !!p.erro); $('#qu').disabled = !p.recodifica;
    const r = $('#rec'), m = { e: num('ce'), d: num('cd'), t: num('ct'), b: num('cb') }; r.hidden = !(m.e || m.d || m.t || m.b) || num('gi') !== 0;   // a moldura só aparece sem girar
    Object.assign(r.style, { left: m.e + '%', right: m.d + '%', top: m.t + '%', bottom: m.b + '%' });
  }
  async function abrir(arquivo) {
    try {
      info = await V.inspecionar(arquivo); URL.revokeObjectURL(urlOrig); urlOrig = URL.createObjectURL(arquivo); vo.src = urlOrig;
      $('#vi').value = 0; $('#vf').value = info.duracao.toFixed(1); $('#vf').max = $('#vi').max = info.duracao.toFixed(1);
      $('#au').checked = info.temAudio; $('#au').disabled = !info.temAudio; $('#res').hidden = true; $('#msg').textContent = '';
      $('#vinfo').textContent = `${info.formato} · ${info.w} × ${info.h} px · ${info.duracao.toFixed(1)} s · ${kb(arquivo.size)} · ${info.temAudio ? 'com áudio' : 'sem áudio'}`;
      $('#zona').hidden = true; $('#editor').hidden = false; atualizar();
    } catch (err) { avisar(err.message, 'erro'); }
  }
  raiz.ondragover = ev => { ev.preventDefault(); $('#zona').classList.add('sobre'); }; raiz.ondragleave = () => $('#zona').classList.remove('sobre');
  $('#arq').onchange = () => { const f = $('#arq').files[0]; $('#arq').value = ''; if (f) abrir(f); };
  raiz.ondrop = ev => { ev.preventDefault(); $('#zona').classList.remove('sobre'); const f = [...ev.dataTransfer.files].find(x => x.type.startsWith('video/')); if (f) abrir(f); else avisar('Solte um arquivo de vídeo.', 'erro'); };
  document.onpaste = null;
  ['vi', 'vf', 'ce', 'cd', 'ct', 'cb', 'gi', 'la', 'au', 'ex'].forEach(id => $('#' + id).addEventListener('input', atualizar));
  $('#vi2').onclick = () => { $('#vi').value = vo.currentTime.toFixed(1); atualizar(); }; $('#vf2').onclick = () => { $('#vf').value = vo.currentTime.toFixed(1); atualizar(); };
  $('#cancel').onclick = () => ctl?.abort();
  $('#salvar').onclick = async () => {
    const p = plano(); if (p.erro) return avisar(p.erro, 'erro');
    ctl = new AbortController(); $('#salvar').disabled = true; $('#cancel').hidden = false; $('#barra').hidden = false; $('#barra').value = 0; $('#msg').textContent = 'Processando…';
    try {
      const r = await V.editar(info, p, { qualidade: $('#qu').value, sinal: ctl.signal, aoProgresso: x => { $('#barra').value = x; $('#msg').textContent = `Processando… ${Math.round(x * 100)}%`; } });
      const nome = (info.arquivo.name || 'video').replace(/\.[^.]*$/, '') + '-editado.' + r.ext;
      URL.revokeObjectURL(urlSaida); urlSaida = URL.createObjectURL(r.blob); $('#vs').src = urlSaida; $('#res').hidden = false;
      baixar(r.blob, nome); $('#msg').textContent = `Pronto: ${kb(r.blob.size)} (original ${kb(info.arquivo.size)}), ${p.saida[0]} × ${p.saida[1]} px. Arquivo baixado: ${nome}`; avisar('Vídeo salvo.', 'ok');
    } catch (err) { $('#msg').textContent = ''; avisar(err.message, err.message === 'Cancelado.' ? 'ok' : 'erro'); }
    finally { $('#salvar').disabled = false; $('#cancel').hidden = true; $('#barra').hidden = true; }
  };
}
