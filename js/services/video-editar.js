// Editar vídeo no navegador e salvar no mesmo formato, com o Mediabunny (WebCodecs). A biblioteca só é carregada quando necessária.
const LIB = new URL('../../vendor/mediabunny/mediabunny.min.mjs', import.meta.url).href;
let M = null;
export const biblioteca = async () => M || (M = await import(LIB));
export const LIMITE_RECODIFICAR_S = 180, LIMITE_ARQUIVO_MB = 1024;
const par = n => Math.max(2, Math.floor(n / 2) * 2);   // H.264 e VP9 pedem largura e altura pares

export async function inspecionar(arquivo) {
  if (arquivo.size > LIMITE_ARQUIVO_MB * 1048576) throw new Error(`O arquivo tem mais de ${LIMITE_ARQUIVO_MB} MB. Use um vídeo menor.`);
  const m = await biblioteca(), input = new m.Input({ source: new m.BlobSource(arquivo), formats: m.ALL_FORMATS });
  try {
    const f = await input.getFormat(), v = await input.getPrimaryVideoTrack();
    if (!v) throw new Error('Não encontrei imagem de vídeo neste arquivo.');
    return { arquivo, formato: f.name, mime: f.mimeType, duracao: await input.computeDuration(), w: await v.getDisplayWidth(), h: await v.getDisplayHeight(), temAudio: !!(await input.getPrimaryAudioTrack()) };
  } catch (err) { throw new Error(/não encontrei/i.test(err.message) ? err.message : 'Não consegui abrir este arquivo como vídeo (formatos aceitos: MP4, MOV, WebM e MKV).'); }
}

const SAIDAS = { mp4: ['Mp4OutputFormat', 'mp4'], mov: ['MovOutputFormat', 'mov'], webm: ['WebMOutputFormat', 'webm'], mkv: ['MkvOutputFormat', 'mkv'] };
export function extensao(nomeFormato) { const n = nomeFormato.toLowerCase(); return n.includes('webm') ? 'webm' : n.includes('matroska') || n.includes('mkv') ? 'mkv' : n.includes('quick') || n.includes('mov') ? 'mov' : n.includes('mp4') ? 'mp4' : null; }

// Transforma as escolhas da tela no que a conversão precisa. margens em % (e, d, t, b); girar em graus (0, 90, 180, 270).
export function planejar({ w, h, duracao, ini, fim, margens = {}, girar = 0, largura = 0, semAudio = false, exato = false }) {
  const fimR = Math.min(fim, duracao), dur = fimR - ini, rw = girar % 180 ? h : w, rh = girar % 180 ? w : h, m = { e: 0, d: 0, t: 0, b: 0, ...margens };
  const esq = Math.round(rw * m.e / 100), topo = Math.round(rh * m.t / 100), cw = rw - esq - Math.round(rw * m.d / 100), ch = rh - topo - Math.round(rh * m.b / 100);
  const corta = m.e || m.d || m.t || m.b, crop = corta ? { left: esq, top: topo, width: par(cw), height: par(ch) } : null, baseW = corta ? par(cw) : rw, baseH = corta ? par(ch) : rh;
  const redim = largura && largura < baseW ? { width: par(largura), height: par(largura * baseH / baseW) } : null;
  const recodifica = !!(crop || girar || redim || exato);
  let erro = '';
  if (!(dur > 0)) erro = 'O fim precisa ser depois do início.';
  else if (m.e + m.d >= 90 || m.t + m.b >= 90) erro = 'Recorte demais: sobra quase nada da imagem.';
  else if (recodifica && dur > LIMITE_RECODIFICAR_S) erro = `Para recodificar, o trecho pode ter no máximo ${LIMITE_RECODIFICAR_S} s (o seu tem ${dur.toFixed(0)} s). Corte antes, sem recortar nem girar.`;
  return { ini, fim: fimR, dur, crop, girar, redim, semAudio, exato, recodifica, saida: redim ? [redim.width, redim.height] : [baseW, baseH], erro };
}

// Converte e devolve o novo arquivo (Blob). sinal: AbortSignal para cancelar.
export async function editar(info, plano, { qualidade = 'media', aoProgresso, sinal } = {}) {
  const m = await biblioteca(), ext = extensao(info.formato);
  if (!ext) throw new Error('Ainda não salvo este formato. Use MP4, MOV, WebM ou MKV.');
  const input = new m.Input({ source: new m.BlobSource(info.arquivo), formats: m.ALL_FORMATS }), alvo = new m.BufferTarget(), saida = new m.Output({ format: new m[SAIDAS[ext][0]](), target: alvo });
  const video = {}, audio = {};
  if (plano.crop) video.crop = plano.crop;
  if (plano.girar) video.rotate = plano.girar;
  if (plano.redim) { video.width = plano.redim.width; video.height = plano.redim.height; video.fit = 'fill'; }
  if (plano.exato) video.forceTranscode = true;
  if (plano.recodifica) video.bitrate = { alta: m.QUALITY_HIGH, media: m.QUALITY_MEDIUM, baixa: m.QUALITY_LOW }[qualidade];
  if (plano.semAudio) audio.discard = true;
  const conv = await m.Conversion.init({ input, output: saida, trim: { start: plano.ini, end: plano.fim }, video, audio });
  const perdidos = conv.discardedTracks.filter(t => t.track.type === 'video');
  if (!conv.isValid || perdidos.length) {
    const porque = { undecodable_source_codec: 'o navegador não consegue ler o formato de imagem deste vídeo', no_encodable_target_codec: 'o navegador não consegue gravar vídeo neste formato' };
    throw new Error('Não foi possível recodificar: ' + (perdidos.map(t => porque[t.reason] || t.reason).join('; ') || 'formato sem suporte') + '. Use o Chrome ou o Edge atualizados, ou só corte o trecho (sem recortar nem girar).');
  }
  if (aoProgresso) conv.onProgress = p => aoProgresso(p);
  sinal?.addEventListener('abort', () => conv.cancel());
  await conv.execute();
  if (sinal?.aborted) throw new Error('Cancelado.');
  return { blob: new Blob([alvo.buffer], { type: info.mime }), ext };
}
