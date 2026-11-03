// ReelFlow — servidor (motor de vídeo)
// Importa vídeos (arquivo ou link direto), guarda na biblioteca e gera cortes em lote com ffmpeg.
// Rodar:  npm install  &&  npm start     (precisa de ffmpeg e ffprobe instalados)

const express = require('express');
const multer = require('multer');
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

const PORTA = Number(process.env.PORTA || process.env.PORT || 3000);
const SENHA = process.env.APP_SENHA || ''; // se definida, o painel pede usuário/senha
const PASTA_DADOS = path.resolve(process.env.PASTA_DADOS || path.join(__dirname, 'dados'));
const PASTA_ORIG = path.join(PASTA_DADOS, 'originais');
const PASTA_CORTES = path.join(PASTA_DADOS, 'cortes');
const PASTA_THUMBS = path.join(PASTA_DADOS, 'thumbs');
const ARQ_DB = path.join(PASTA_DADOS, 'db.json');
const LIMITE_MB = Number(process.env.LIMITE_MB || 500);
const MAX_CORTES = 50;

for (const p of [PASTA_DADOS, PASTA_ORIG, PASTA_CORTES, PASTA_THUMBS]) fs.mkdirSync(p, { recursive: true });

// ---------- "banco" simples em JSON ----------
let db = { videos: [] };
try { db = JSON.parse(fs.readFileSync(ARQ_DB, 'utf8')); } catch { /* primeira execução */ }
// cortes que estavam processando quando o servidor caiu não vão terminar
for (const v of db.videos) for (const c of v.cortes || []) if (c.status === 'processando' || c.status === 'na fila') { c.status = 'erro'; c.erro = 'Servidor reiniciado durante o processamento'; }
let salvando = Promise.resolve();
function salvar() {
  salvando = salvando.then(() => fs.promises.writeFile(ARQ_DB + '.tmp', JSON.stringify(db, null, 2))
    .then(() => fs.promises.rename(ARQ_DB + '.tmp', ARQ_DB))).catch(e => console.error('Erro ao salvar db:', e));
  return salvando;
}
const novoId = () => crypto.randomBytes(6).toString('hex');
const acharVideo = id => db.videos.find(v => v.id === id);

// ---------- ffmpeg ----------
function rodar(cmd, args) {
  return new Promise((ok, falha) => {
    const p = spawn(cmd, args);
    let out = '', err = '';
    p.stdout.on('data', d => out += d);
    p.stderr.on('data', d => { err += d; if (err.length > 20000) err = err.slice(-20000); });
    p.on('error', falha);
    p.on('close', code => code === 0 ? ok(out) : falha(new Error(err.split('\n').filter(Boolean).slice(-3).join(' | ') || `${cmd} saiu com código ${code}`)));
  });
}
async function infoVideo(arquivo) {
  const out = await rodar('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', arquivo]);
  const j = JSON.parse(out);
  const v = (j.streams || []).find(s => s.codec_type === 'video');
  if (!v) throw new Error('O arquivo não tem trilha de vídeo');
  const temAudio = (j.streams || []).some(s => s.codec_type === 'audio');
  return { duracao: Number(j.format.duration) || 0, largura: v.width, altura: v.height, temAudio };
}
async function gerarThumb(arquivo, destino, segundo) {
  await rodar('ffmpeg', ['-y', '-ss', String(Math.max(0, segundo)), '-i', arquivo, '-frames:v', '1',
    '-vf', 'scale=360:-2', '-q:v', '4', destino]);
}

const FORMATOS = {
  original: null,
  '9x16': 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1',   // Reels/TikTok (preenche e corta as laterais)
  '9x16-bordas': 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1', // mantém tudo, com faixas
  '1x1': 'scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080,setsar=1',
};

async function cortar(video, corte) {
  const entrada = path.join(PASTA_ORIG, video.arquivo);
  const saida = path.join(PASTA_CORTES, corte.arquivo);
  const dur = corte.fim - corte.inicio;
  const args = ['-y', '-ss', String(corte.inicio), '-i', entrada, '-t', String(dur)];
  const vf = FORMATOS[corte.formato];
  if (vf) args.push('-vf', vf);
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p');
  if (video.temAudio) args.push('-c:a', 'aac', '-b:a', '128k'); else args.push('-an');
  args.push('-movflags', '+faststart', saida);
  await rodar('ffmpeg', args);
  await gerarThumb(saida, path.join(PASTA_THUMBS, corte.id + '.jpg'), Math.min(1, dur / 2));
}

// fila: um corte por vez (protege a VPS)
const fila = [];
let ocupado = false;
function enfileirar(videoId, corteId) { fila.push({ videoId, corteId }); processarFila(); }
async function processarFila() {
  if (ocupado) return;
  const item = fila.shift();
  if (!item) return;
  ocupado = true;
  const video = acharVideo(item.videoId);
  const corte = video && video.cortes.find(c => c.id === item.corteId);
  if (corte) {
    corte.status = 'processando'; salvar();
    try { await cortar(video, corte); corte.status = 'pronto'; }
    catch (e) { corte.status = 'erro'; corte.erro = e.message; console.error('Corte falhou:', e.message); }
    corte.terminadoEm = new Date().toISOString();
    salvar();
  }
  ocupado = false;
  processarFila();
}

// ---------- helpers ----------
function lerTempo(t) { // aceita 75, "75", "1:15", "00:01:15", "1:15.5"
  if (typeof t === 'number') return t;
  const s = String(t || '').trim().replace(',', '.');
  if (!s) return NaN;
  return s.split(':').reduce((acc, p) => acc * 60 + Number(p), 0);
}
function nomeSeguro(nome) {
  return String(nome || 'video').replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} _-]+/gu, ' ').trim().slice(0, 80) || 'video';
}
async function registrarVideo(arquivoTemp, nomeOriginal, origem) {
  const id = novoId();
  const arquivo = id + '.mp4';
  const destino = path.join(PASTA_ORIG, arquivo);
  let info;
  try { info = await infoVideo(arquivoTemp); }
  catch (e) { fs.rmSync(arquivoTemp, { force: true }); throw new Error('Não consegui ler esse vídeo (' + e.message + ')'); }
  // guarda como veio se já for mp4/h264; senão converte para mp4 compatível
  const ehMp4 = /\.mp4$/i.test(nomeOriginal || '');
  if (ehMp4) fs.renameSync(arquivoTemp, destino);
  else {
    try { await rodar('ffmpeg', ['-y', '-i', arquivoTemp, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', ...(info.temAudio ? ['-c:a', 'aac'] : ['-an']), '-movflags', '+faststart', destino]); }
    finally { fs.rmSync(arquivoTemp, { force: true }); }
  }
  await gerarThumb(destino, path.join(PASTA_THUMBS, id + '.jpg'), Math.min(1, info.duracao / 2)).catch(() => {});
  const video = { id, titulo: nomeSeguro(nomeOriginal), arquivo, origem, ...info, criadoEm: new Date().toISOString(), cortes: [] };
  db.videos.unshift(video);
  await salvar();
  return video;
}

// ---------- app ----------
const app = express();
app.use(express.json({ limit: '1mb' }));

if (SENHA) {
  app.use((req, res, next) => {
    const [tipo, cred] = (req.headers.authorization || '').split(' ');
    const senha = tipo === 'Basic' ? Buffer.from(cred || '', 'base64').toString().split(':').slice(1).join(':') : '';
    if (senha === SENHA) return next();
    res.set('WWW-Authenticate', 'Basic realm="ReelFlow"').status(401).send('Senha necessária');
  });
}

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/index.html', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/painel.html', (req, res) => res.sendFile(path.join(__dirname, 'painel.html')));
app.get('/painel', (req, res) => res.sendFile(path.join(__dirname, 'painel.html')));
app.use('/media/originais', express.static(PASTA_ORIG));
app.use('/media/cortes', express.static(PASTA_CORTES));
app.use('/media/thumbs', express.static(PASTA_THUMBS));

app.get('/api/status', (req, res) => res.json({ ok: true, versao: '0.2.0', fila: fila.length, processando: ocupado }));

app.get('/api/videos', (req, res) => res.json(db.videos));
app.get('/api/videos/:id', (req, res) => {
  const v = acharVideo(req.params.id);
  v ? res.json(v) : res.status(404).json({ erro: 'Vídeo não encontrado' });
});

const upload = multer({ dest: path.join(PASTA_DADOS, 'tmp'), limits: { fileSize: LIMITE_MB * 1024 * 1024 } });
app.post('/api/videos', upload.single('video'), async (req, res) => {
  if (!req.file) return res.status(400).json({ erro: 'Envie um arquivo no campo "video"' });
  try { res.json(await registrarVideo(req.file.path, req.file.originalname, 'arquivo')); }
  catch (e) { res.status(400).json({ erro: e.message }); }
});

// link DIRETO para um arquivo de vídeo seu (ex.: Google Drive público, Dropbox ?dl=1, seu servidor)
app.post('/api/videos/link', async (req, res) => {
  const url = String(req.body.url || '').trim();
  if (!/^https?:\/\//i.test(url)) return res.status(400).json({ erro: 'Cole um link começando com http:// ou https://' });
  const tmp = path.join(PASTA_DADOS, 'tmp', novoId());
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  try {
    let r;
    try { r = await fetch(url, { redirect: 'follow' }); }
    catch { throw new Error('Não consegui acessar esse link. Confira se ele é público e está certo.'); }
    if (!r.ok || !r.body) throw new Error('O link respondeu com erro ' + r.status);
    const tipo = r.headers.get('content-type') || '';
    if (/text\/html/i.test(tipo)) throw new Error('Esse link abre uma página, não um arquivo de vídeo. Use o link direto do arquivo (.mp4).');
    const tam = Number(r.headers.get('content-length') || 0);
    if (tam > LIMITE_MB * 1024 * 1024) throw new Error(`Arquivo maior que ${LIMITE_MB} MB`);
    let baixado = 0;
    const corpo = Readable.fromWeb(r.body);
    corpo.on('data', c => { baixado += c.length; if (baixado > LIMITE_MB * 1024 * 1024) corpo.destroy(new Error(`Arquivo maior que ${LIMITE_MB} MB`)); });
    await pipeline(corpo, fs.createWriteStream(tmp));
    const nome = decodeURIComponent(new URL(r.url || url).pathname.split('/').pop() || 'video-link');
    res.json(await registrarVideo(tmp, /\.mp4$/i.test(nome) ? nome : nome + '.link', 'link'));
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    res.status(400).json({ erro: e.message });
  }
});

app.patch('/api/videos/:id', (req, res) => {
  const v = acharVideo(req.params.id);
  if (!v) return res.status(404).json({ erro: 'Vídeo não encontrado' });
  if (req.body.titulo) v.titulo = nomeSeguro(req.body.titulo);
  salvar(); res.json(v);
});

app.delete('/api/videos/:id', async (req, res) => {
  const v = acharVideo(req.params.id);
  if (!v) return res.status(404).json({ erro: 'Vídeo não encontrado' });
  if (v.cortes.some(c => c.status === 'processando')) return res.status(409).json({ erro: 'Espere os cortes terminarem antes de apagar' });
  for (const c of v.cortes) { fs.rmSync(path.join(PASTA_CORTES, c.arquivo), { force: true }); fs.rmSync(path.join(PASTA_THUMBS, c.id + '.jpg'), { force: true }); }
  fs.rmSync(path.join(PASTA_ORIG, v.arquivo), { force: true });
  fs.rmSync(path.join(PASTA_THUMBS, v.id + '.jpg'), { force: true });
  db.videos = db.videos.filter(x => x !== v);
  await salvar(); res.json({ ok: true });
});

// gerar cortes em lote
// corpo: { modo: "duracao", segundos: 30, formato: "9x16" }
//    ou: { modo: "trechos", trechos: [{inicio:"0:12", fim:"0:28", nome:"Gancho"}], formato: "9x16" }
app.post('/api/videos/:id/cortes', async (req, res) => {
  const v = acharVideo(req.params.id);
  if (!v) return res.status(404).json({ erro: 'Vídeo não encontrado' });
  const formato = req.body.formato in FORMATOS ? req.body.formato : '9x16';
  let trechos = [];
  if (req.body.modo === 'duracao') {
    const seg = Number(req.body.segundos);
    if (!(seg >= 3)) return res.status(400).json({ erro: 'A duração de cada corte precisa ser de pelo menos 3 segundos' });
    for (let i = 0; i < v.duracao - 1; i += seg) trechos.push({ inicio: i, fim: Math.min(i + seg, v.duracao) });
    // um último pedaço muito curto é juntado ao anterior
    if (trechos.length > 1 && trechos.at(-1).fim - trechos.at(-1).inicio < 3) { trechos.pop(); trechos.at(-1).fim = v.duracao; }
  } else {
    for (const t of req.body.trechos || []) {
      const inicio = lerTempo(t.inicio), fim = lerTempo(t.fim);
      if (!(inicio >= 0) || !(fim > inicio)) return res.status(400).json({ erro: `Trecho inválido: ${t.inicio} – ${t.fim}` });
      if (inicio >= v.duracao) return res.status(400).json({ erro: `O trecho ${t.inicio} começa depois do fim do vídeo` });
      trechos.push({ inicio, fim: Math.min(fim, v.duracao), nome: t.nome ? String(t.nome).slice(0, 60) : '' });
    }
  }
  if (!trechos.length) return res.status(400).json({ erro: 'Nenhum trecho para cortar' });
  if (trechos.length > MAX_CORTES) return res.status(400).json({ erro: `No máximo ${MAX_CORTES} cortes por vez` });

  const novos = trechos.map((t, i) => {
    const id = novoId();
    return { id, nome: t.nome || `Corte ${v.cortes.length + i + 1}`, inicio: +t.inicio.toFixed(2), fim: +t.fim.toFixed(2),
      formato, arquivo: id + '.mp4', status: 'na fila', criadoEm: new Date().toISOString() };
  });
  v.cortes.push(...novos);
  await salvar();
  novos.forEach(c => enfileirar(v.id, c.id));
  res.json({ ok: true, cortes: novos });
});

app.delete('/api/videos/:id/cortes/:corteId', async (req, res) => {
  const v = acharVideo(req.params.id);
  const c = v && v.cortes.find(x => x.id === req.params.corteId);
  if (!c) return res.status(404).json({ erro: 'Corte não encontrado' });
  if (c.status === 'processando') return res.status(409).json({ erro: 'Esse corte ainda está sendo feito' });
  const i = fila.findIndex(f => f.corteId === c.id); if (i >= 0) fila.splice(i, 1);
  fs.rmSync(path.join(PASTA_CORTES, c.arquivo), { force: true });
  fs.rmSync(path.join(PASTA_THUMBS, c.id + '.jpg'), { force: true });
  v.cortes = v.cortes.filter(x => x !== c);
  await salvar(); res.json({ ok: true });
});

app.use((err, req, res, next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ erro: `Arquivo maior que ${LIMITE_MB} MB` });
  console.error(err); res.status(500).json({ erro: 'Erro interno: ' + (err && err.message) });
});

// confere se o ffmpeg existe antes de subir
rodar('ffmpeg', ['-version']).then(() => {
  app.listen(PORTA, () => console.log(`ReelFlow rodando em http://localhost:${PORTA}  (painel: /painel)${SENHA ? '  [protegido por senha]' : ''}`));
}).catch(() => {
  console.error('ffmpeg não encontrado. Instale com:  sudo apt install -y ffmpeg');
  process.exit(1);
});
