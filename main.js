// Post-its — processo principal (Electron rodando via XWayland).
// No GNOME/Wayland, apenas clientes X11 conseguem se posicionar e ficar por cima;
// por isso forçamos ozone-platform=x11 (o lançador /usr/bin/postits também faz isso).
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, shell, dialog, safeStorage } = require('electron');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const sync = require('./sync');

app.commandLine.appendSwitch('ozone-platform', 'x11');
app.commandLine.appendSwitch('lang', 'pt-BR');
app.setName('postits');
app.setPath('userData', process.env.POSTITS_DEV_DIR ? path.join(process.env.POSTITS_DEV_DIR, 'electron') : path.join(os.homedir(), '.cache', 'postits'));

const DEV = process.env.POSTITS_DEV_DIR || ''; // modo de teste: dados isolados, sem autostart
const DIR = DEV || path.join(os.homedir(), '.config', 'postits');
const FILE = path.join(DIR, 'dados.json');
const AUTOSTART_DIR = DEV ? path.join(DEV, 'autostart') : path.join(os.homedir(), '.config', 'autostart');
const AUTOSTART_FILE = path.join(AUTOSTART_DIR, 'postits.desktop');
const EDGE_W = 720; // largura da faixa invisível na borda (fichário + post-it ao lado + sombra)
const ICON = path.join(__dirname, 'assets', 'icon.png');
const TRAY_ICON = path.join(__dirname, 'assets', 'tray.png');

// ---------------------------------------------------------------- dados
const FLUXO_PADRAO = ['Protocolo', 'Análise', 'Ajustes', 'Assinatura', 'Fim'];
let seq = 0;
const uid = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function novoPostit(o = {}) {
  const nomes = o.etapas || data?.fluxoPadrao || FLUXO_PADRAO;
  const etapas = nomes.map((n) => (typeof n === 'string' ? { id: uid('e'), nome: n } : n));
  const atualIdx = Math.max(0, o.atualNome ? nomes.indexOf(o.atualNome) : 0);
  return {
    id: uid('p'),
    titulo: o.titulo ?? 'Novo processo',
    subtitulo: o.subtitulo ?? '',
    data: o.data ?? hoje(),
    cor: o.cor ?? '#ffe873',
    etapas,
    atual: etapas[atualIdx]?.id ?? null,
    tramite: o.tramite ?? '',
    grupo: o.grupo ?? null,
    marcadores: Array.isArray(o.marcadores) ? o.marcadores : [],
    fixado: null,
  };
}

// marcadores (bandeirinhas adesivas): o usuário pode renomear, recolorir, criar e apagar
const MARCADORES_PADRAO = [
  { id: 'm-urgente', nome: 'Urgente', cor: '#e03131' },
  { id: 'm-prazo', nome: 'Prazo', cor: '#f08c00' },
  { id: 'm-aguardando', nome: 'Aguardando', cor: '#1c7ed6' },
  { id: 'm-importante', nome: 'Importante', cor: '#7048e8' },
  { id: 'm-revisar', nome: 'Revisar', cor: '#2f9e44' },
];

const COR_GRUPO = '#f2b632';
function novoGrupo(o = {}) {
  return { id: uid('g'), nome: o.nome ?? 'Novo grupo', cor: o.cor ?? COR_GRUPO, recolhido: false };
}

function seed() {
  const d = '2026-12-15';
  const fb = 'Corrigido, falta enviar para assinatura';
  const r = {
    versao: 1,
    fluxoPadrao: [...FLUXO_PADRAO],
    fluxoMod: 1,
    config: {},
    grupos: [],
    marcadores: MARCADORES_PADRAO.map((m) => ({ ...m })),
    postits: [
      novoPostit({ titulo: '12.345/2026', subtitulo: '1º Termo Aditivo ao Contrato 018/2026', etapas: ['Protocolo', 'Jurídico', 'Assinaturas', 'Fim'], atualNome: 'Jurídico', tramite: 'Em análise no jurídico', data: d }),
      novoPostit({ titulo: '3.210/2026', subtitulo: 'Contrato de Manutenção 007/2026', etapas: FLUXO_PADRAO, atualNome: 'Ajustes', tramite: fb, data: d }),
      novoPostit({ titulo: '3.457/2026', subtitulo: 'Convênio de Cooperação 002/2026', etapas: FLUXO_PADRAO, atualNome: 'Ajustes', tramite: fb, data: d }),
      novoPostit({ titulo: '2.981/2026', subtitulo: 'Ata de Registro de Preços 011/2026', etapas: FLUXO_PADRAO, atualNome: 'Assinatura', tramite: 'Aguardando assinatura das partes', data: d }),
      novoPostit({ titulo: '27.604/2025', subtitulo: '2º Termo Aditivo ao Contrato 044/2025', etapas: FLUXO_PADRAO, atualNome: 'Protocolo', tramite: 'Aguardando análise jurídica', data: d }),
    ],
  };
  // exemplos de instalação nova: mod = 1, para nunca passarem por cima de dados de outro aparelho
  for (const l of ['postits', 'marcadores']) for (const it of r[l]) it.mod = 1;
  return r;
}

function normalizar(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.postits)) throw new Error('formato inválido');
  d.versao = 1;
  d.config = d.config && typeof d.config === 'object' ? d.config : {};
  d.grupos = (Array.isArray(d.grupos) ? d.grupos : []).filter((g) => g && typeof g === 'object').map((g) => ({
    id: String(g.id || uid('g')),
    nome: String(g.nome ?? ''),
    cor: /^#[0-9a-f]{6}$/i.test(g.cor) ? g.cor : COR_GRUPO,
    recolhido: !!g.recolhido,
    mod: Number.isFinite(g.mod) ? g.mod : undefined,
  }));
  const idsGrupos = new Set(d.grupos.map((g) => g.id));
  d.marcadores = (Array.isArray(d.marcadores) ? d.marcadores : MARCADORES_PADRAO.map((m) => ({ ...m })))
    .filter((m) => m && typeof m === 'object').map((m) => ({
      id: String(m.id || uid('m')),
      nome: String(m.nome ?? '').slice(0, 30),
      cor: /^#[0-9a-f]{6}$/i.test(m.cor) ? m.cor : '#e03131',
      mod: Number.isFinite(m.mod) ? m.mod : undefined,
    }));
  const idsMarc = new Set(d.marcadores.map((m) => m.id));
  d.fluxoPadrao = Array.isArray(d.fluxoPadrao) && d.fluxoPadrao.length ? d.fluxoPadrao.map(String) : [...FLUXO_PADRAO];
  d.postits = d.postits.filter((p) => p && typeof p === 'object').map((p) => {
    const etapas = (Array.isArray(p.etapas) ? p.etapas : []).map((e) =>
      typeof e === 'string' ? { id: uid('e'), nome: e } : { id: String(e.id || uid('e')), nome: String(e.nome ?? '') });
    return {
      id: String(p.id || uid('p')),
      titulo: String(p.titulo ?? ''),
      subtitulo: String(p.subtitulo ?? ''),
      data: /^\d{4}-\d{2}-\d{2}$/.test(p.data) ? p.data : hoje(),
      cor: /^#[0-9a-f]{6}$/i.test(p.cor) ? p.cor : '#ffe873',
      etapas,
      atual: etapas.some((e) => e.id === p.atual) ? p.atual : (etapas[0]?.id ?? null),
      tramite: String(p.tramite ?? ''),
      grupo: idsGrupos.has(p.grupo) ? p.grupo : null,
      marcadores: [...new Set((Array.isArray(p.marcadores) ? p.marcadores : []).map(String))].filter((id) => idsMarc.has(id)),
      fixado: p.fixado && Number.isFinite(p.fixado.x) && Number.isFinite(p.fixado.y)
        ? { x: Math.round(p.fixado.x), y: Math.round(p.fixado.y) } : null,
      mod: Number.isFinite(p.mod) ? p.mod : undefined,
    };
  });
  // campos da sincronização (ver SINCRONIZACAO.md)
  d.apagados = d.apagados && typeof d.apagados === 'object' && !Array.isArray(d.apagados) ? d.apagados : {};
  d.ordemMod = d.ordemMod && typeof d.ordemMod === 'object' && !Array.isArray(d.ordemMod) ? d.ordemMod : {};
  if (!Number.isFinite(d.fluxoMod)) delete d.fluxoMod;
  return d;
}

let data = null;
let foto = null; // como cada item estava no último salvamento (para saber o que mudou)
function tirarFoto() {
  let padrao = Date.now();
  try { padrao = Math.floor(fs.statSync(FILE).mtimeMs); } catch (_) {}
  foto = sync.carimbar(data, null, { padrao }).foto;
}
function carregar() {
  try {
    if (fs.existsSync(FILE)) return normalizar(JSON.parse(fs.readFileSync(FILE, 'utf8')));
  } catch (e) {
    try { fs.copyFileSync(FILE, path.join(DIR, `dados.corrompido-${Date.now()}.json`)); } catch (_) {}
    console.error('Não consegui ler dados.json, começando com os dados iniciais:', e.message);
  }
  return seed();
}

let saveTimer = null;
function gravarAgora() {
  clearTimeout(saveTimer); saveTimer = null;
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  if (fs.existsSync(FILE)) { try { fs.copyFileSync(FILE, FILE + '.bak'); } catch (_) {} }
  fs.renameSync(tmp, FILE);
}
function gravar() { clearTimeout(saveTimer); saveTimer = setTimeout(gravarAgora, 250); }

function mudou({ salvar = true } = {}) {
  const c = sync.carimbar(data, foto);
  foto = c.foto;
  if (c.mudou) agendarSync(4000, true);
  if (salvar) gravar();
  sincronizarFixados();
  for (const w of [edge, editor, rapida, ...fixados.values()]) if (w && !w.isDestroyed()) w.webContents.send('dados', data);
  atualizarMenu();
}

// ---------------------------------------------------------------- post-its fixados na tela
const MARGEM = 28;      // espaço em volta do papel para a sombra (igual à folga do cartão na borda)
const NOTA_W = 300;
const fixados = new Map(); // id -> BrowserWindow

function posicaoValida(x, y) {
  return screen.getAllDisplays().some(({ workArea: a }) =>
    x + MARGEM + 120 > a.x && x + MARGEM + 40 < a.x + a.width && y + MARGEM > a.y - 10 && y + MARGEM + 40 < a.y + a.height);
}

function criarFixado(p, animar) {
  let { x, y } = p.fixado;
  if (!posicaoValida(x, y)) { // monitor desligado ou posição perdida: traz para a tela principal
    const a = screen.getPrimaryDisplay().workArea;
    x = Math.round(a.x + a.width - NOTA_W - 2 * MARGEM - 40); y = Math.round(a.y + 60 + fixados.size * 34);
    p.fixado = { x, y }; gravar();
  }
  const w = new BrowserWindow({
    x, y, width: NOTA_W + 2 * MARGEM, height: 240, show: false, frame: false, transparent: true,
    backgroundColor: '#00000000', resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    skipTaskbar: true, alwaysOnTop: true, hasShadow: false, title: 'Post-it',
    webPreferences: { preload: path.join(__dirname, 'src', 'preload.js'), contextIsolation: true, sandbox: true },
  });
  w._postit = p.id;
  w._alvo = { x, y };
  fixados.set(p.id, w);
  w.loadFile(path.join(__dirname, 'src', 'fixado.html'), { query: { id: p.id, animar: animar ? '1' : '' } });
  w.webContents.on('did-finish-load', () => w.webContents.send('dados', data));
  let mostrado = false;
  w.on('ready-to-show', () => {
    if (mostrado) return; mostrado = true;
    w.showInactive();
    w.setAlwaysOnTop(true, 'floating');
    w.setVisibleOnAllWorkspaces(true);
    const reforca = () => { if (!w.isDestroyed()) w.setPosition(w._alvo.x, w._alvo.y); };
    setTimeout(reforca, 120); setTimeout(reforca, 600);
    if (animar && edge) setTimeout(() => edge && !edge.isDestroyed() && edge.webContents.send('fixado-pronto', p.id), 140);
  });
  let tMove = null;
  w.on('move', () => {
    clearTimeout(tMove);
    tMove = setTimeout(() => {
      if (w.isDestroyed()) return;
      const q = data.postits.find((z) => z.id === w._postit);
      const [nx, ny] = w.getPosition();
      if (q && q.fixado && (q.fixado.x !== nx || q.fixado.y !== ny)) { q.fixado = { x: nx, y: ny }; w._alvo = { x: nx, y: ny }; gravar(); }
    }, 350);
  });
  w.on('closed', () => { if (fixados.get(p.id) === w) fixados.delete(p.id); });
}

function fecharFixado(id) {
  const w = fixados.get(id);
  if (!w) return;
  fixados.delete(id);
  if (w.isDestroyed()) return;
  w.webContents.send('sair');
  setTimeout(() => !w.isDestroyed() && w.destroy(), 320);
}

function sincronizarFixados() {
  const vivos = new Set();
  for (const p of data.postits) {
    if (!p.fixado) continue;
    vivos.add(p.id);
    if (!fixados.has(p.id)) criarFixado(p, p._animar);
    delete p._animar;
  }
  for (const id of [...fixados.keys()]) if (!vivos.has(id)) fecharFixado(id);
}

ipcMain.on('fixar', (_e, { id, pos }) => {
  const p = data.postits.find((x) => x.id === id);
  if (!p || p.fixado) return;
  let x, y;
  if (pos && edge && !edge.isDestroyed()) { // veio da borda: nasce exatamente onde o cartão estava
    const b = edge.getBounds();
    x = b.x + pos.x - MARGEM; y = b.y + pos.y - MARGEM;
  } else {
    const a = telaAlvo().workArea;
    x = a.x + a.width - NOTA_W - 2 * MARGEM - 50; y = a.y + 80 + fixados.size * 34;
  }
  p.fixado = { x: Math.round(x), y: Math.round(y) };
  Object.defineProperty(p, '_animar', { value: !!pos, enumerable: false, configurable: true, writable: true });
  mudou();
});
ipcMain.on('desafixar', (_e, id) => {
  const p = data.postits.find((x) => x.id === id);
  if (!p || !p.fixado) return;
  p.fixado = null;
  mudou();
});
ipcMain.on('chamar-fixado', (_e, id) => {
  const w = fixados.get(id);
  if (w && !w.isDestroyed()) { w.showInactive(); w.moveTop(); w.webContents.send('chamar'); }
});
ipcMain.on('tamanho-fixado', (e, t) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  const { h, bands } = typeof t === 'object' && t ? t : { h: t, bands: null };
  if (!w || !fixados.has(w._postit) || !Number.isFinite(h)) return;
  const alt = Math.ceil(h) + 2 * MARGEM;
  const base = NOTA_W + 2 * MARGEM;
  // as bandeirinhas saem pela direita do papel: a janela cresce só o necessário, e o recorte (shape)
  // deixa clicável apenas o post-it e as bandeirinhas, não o retângulo vazio ao lado
  const fora = bands && Number.isFinite(bands.direita) ? Math.max(0, Math.ceil(bands.direita) + 4 - base) : 0;
  const larg = base + fora;
  const b = w.getBounds();
  if (b.height !== alt || b.width !== larg) w.setBounds({ x: w._alvo.x, y: w._alvo.y, width: larg, height: alt });
  const forma = [{ x: 0, y: 0, width: base, height: alt }];
  if (fora) forma.push({ x: base - 1, y: Math.max(0, Math.floor(bands.topo) - 3), width: fora + 1, height: Math.ceil(bands.altura) + 7 });
  w.setShape(forma);
});

// ---------------------------------------------------------------- borda
let edge = null;
let edgeShape = [{ x: EDGE_W - 1, y: 0, width: 1, height: 1 }];

function telaAlvo() {
  const ds = screen.getAllDisplays();
  const pref = data.config.tela;
  if (pref === 'principal') return screen.getPrimaryDisplay();
  if (pref != null && pref !== 'direita') {
    const d = ds.find((x) => String(x.id) === String(pref));
    if (d) return d;
  }
  return ds.reduce((a, b) => (b.bounds.x + b.bounds.width > a.bounds.x + a.bounds.width ? b : a));
}

function posicionarBorda() {
  if (!edge || edge.isDestroyed()) return;
  const wa = telaAlvo().workArea;
  const largura = Math.min(EDGE_W, wa.width);
  const b = { x: wa.x + wa.width - largura, y: wa.y, width: largura, height: wa.height };
  edge.setBounds(b);
  // o Mutter às vezes reposiciona a janela logo depois de mapear: insistimos.
  setTimeout(() => edge && !edge.isDestroyed() && edge.setBounds(b), 250);
  setTimeout(() => { if (edge && !edge.isDestroyed()) { edge.setBounds(b); edge.setAlwaysOnTop(true, 'screen-saver'); } }, 1200);
  edge.webContents.send('layout', { width: b.width, height: b.height });
}

function criarBorda() {
  edge = new BrowserWindow({
    width: EDGE_W, height: 600, show: false, frame: false, transparent: true,
    backgroundColor: '#00000000', resizable: false, movable: false, minimizable: false,
    maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true,
    focusable: false, hasShadow: false, type: 'dock', title: 'Post-its',
    webPreferences: { preload: path.join(__dirname, 'src', 'preload.js'), contextIsolation: true, sandbox: true },
  });
  edge.setShape(edgeShape);
  edge.loadFile(path.join(__dirname, 'src', 'edge.html'));
  edge.once('ready-to-show', () => {
    edge.showInactive();
    edge.setAlwaysOnTop(true, 'screen-saver');
    edge.setVisibleOnAllWorkspaces(true);
    edge.setAlwaysOnTop(true, 'screen-saver');
    posicionarBorda();
  });
  edge.webContents.on('did-finish-load', () => { edge.webContents.send('dados', data); posicionarBorda(); });
  edge.on('closed', () => { edge = null; });
}

// ---------------------------------------------------------------- editor
let editor = null;
function abrirEditor(sel) {
  if (editor && !editor.isDestroyed()) {
    if (sel) editor.webContents.send('selecionar', sel);
    editor.show(); editor.focus();
    return;
  }
  const area = screen.getPrimaryDisplay().workArea;
  const W = Math.min(1080, area.width - 40), H = Math.min(760, area.height - 40);
  editor = new BrowserWindow({
    width: W, height: H, minWidth: 900, minHeight: 560,
    x: Math.round(area.x + (area.width - W) / 2), y: Math.round(area.y + (area.height - H) / 2),
    show: false, frame: false, backgroundColor: '#f7f1de', title: 'Post-its', icon: ICON,
    webPreferences: { preload: path.join(__dirname, 'src', 'preload.js'), contextIsolation: true, sandbox: true },
  });
  editor.loadFile(path.join(__dirname, 'src', 'editor.html'), { query: { sel: sel || '' } });
  editor.once('ready-to-show', () => {
    editor.show(); editor.focus(); // posição fica por conta do GNOME (respeita o auto-tiling do Zorin)
  });
  editor.webContents.on('did-finish-load', () => editor.webContents.send('dados', data));
  editor.on('closed', () => { editor = null; });
  if (DEV) { editor.on('resize', () => console.log('EDITOR resize', JSON.stringify(editor.getBounds()))); editor.on('move', () => console.log('EDITOR move', JSON.stringify(editor.getBounds()))); console.log('EDITOR pedido', W, H); }
}

// ---------------------------------------------------------------- IPC
ipcMain.handle('obter-dados', () => data);
ipcMain.on('forma', (e, rects) => {
  if (!edge || e.sender !== edge.webContents || !Array.isArray(rects)) return;
  const r = rects.map((q) => ({ x: Math.max(0, Math.floor(q.x)), y: Math.max(0, Math.floor(q.y)), width: Math.ceil(q.width), height: Math.ceil(q.height) }))
    .filter((q) => q.width > 0 && q.height > 0);
  edgeShape = r.length ? r : [{ x: edge.getBounds().width - 1, y: 0, width: 1, height: 1 }]; // lista vazia = janela inteira; nunca mandar vazia
  edge.setShape(edgeShape);
});
ipcMain.on('abrir-editor', (_e, id) => abrirEditor(id));
ipcMain.on('salvar-postit', (_e, p) => {
  const n = normalizar({ grupos: data.grupos, marcadores: data.marcadores, postits: [p] }).postits[0];
  const i = data.postits.findIndex((x) => x.id === n.id);
  if (i >= 0) n.fixado = data.postits[i].fixado; // fixar/posição só mudam pelos canais próprios
  if (i >= 0) data.postits[i] = n; else data.postits.push(n);
  mudou();
});
ipcMain.on('marcar-atual', (_e, { id, etapa }) => {
  const p = data.postits.find((x) => x.id === id);
  if (!p || !p.etapas.some((x) => x.id === etapa) || p.atual === etapa) return;
  p.atual = etapa; p.data = hoje();
  mudou();
});
ipcMain.handle('novo-postit', (_e, grupo) => {
  const p = novoPostit({ grupo: data.grupos.some((g) => g.id === grupo) ? grupo : null });
  data.postits.push(p);
  mudou();
  return p.id;
});
ipcMain.on('apagar-postit', (_e, id) => { data.postits = data.postits.filter((p) => p.id !== id); mudou(); });
ipcMain.on('mover-postit', (_e, { id, dir }) => {
  // troca de lugar com o vizinho mais próximo do mesmo grupo
  const i = data.postits.findIndex((p) => p.id === id);
  if (i < 0) return;
  const gr = data.postits[i].grupo;
  let j = i + dir;
  while (j >= 0 && j < data.postits.length && data.postits[j].grupo !== gr) j += dir;
  if (j < 0 || j >= data.postits.length) return;
  [data.postits[i], data.postits[j]] = [data.postits[j], data.postits[i]];
  mudou();
});

// ---------------------------------------------------------------- grupos
ipcMain.handle('grupo-criar', (_e, o = {}) => {
  const g = novoGrupo({ nome: o.nome, cor: o.cor });
  data.grupos.push(g);
  if (o.postit) { const p = data.postits.find((x) => x.id === o.postit); if (p) p.grupo = g.id; }
  mudou();
  return g.id;
});
ipcMain.on('grupo-salvar', (_e, g) => {
  const n = normalizar({ grupos: [g], postits: [] }).grupos[0];
  const i = data.grupos.findIndex((x) => x.id === n.id);
  if (i < 0) return;
  data.grupos[i] = n;
  mudou();
});
ipcMain.on('grupo-apagar', (_e, id) => {
  data.grupos = data.grupos.filter((g) => g.id !== id);
  data.postits.forEach((p) => { if (p.grupo === id) p.grupo = null; }); // os post-its ficam, só saem do grupo
  mudou();
});
ipcMain.on('grupo-mover', (_e, { id, dir }) => {
  const i = data.grupos.findIndex((g) => g.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= data.grupos.length) return;
  [data.grupos[i], data.grupos[j]] = [data.grupos[j], data.grupos[i]];
  mudou();
});
ipcMain.on('grupo-recolher', (_e, { id, recolhido }) => {
  const g = data.grupos.find((x) => x.id === id);
  if (!g) return;
  g.recolhido = !!recolhido;
  mudou();
});
ipcMain.on('postit-grupo', (_e, { id, grupo }) => {
  const p = data.postits.find((x) => x.id === id);
  if (!p) return;
  p.grupo = data.grupos.some((g) => g.id === grupo) ? grupo : null;
  mudou();
});

ipcMain.on('salvar-fluxo', (_e, nomes) => {
  if (Array.isArray(nomes) && nomes.length) { data.fluxoPadrao = nomes.map(String).filter(Boolean); mudou(); }
});
ipcMain.on('janela', (e, acao) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w) return;
  if (acao === 'fechar') w.close();
  if (acao === 'minimizar') w.minimize();
  if (acao === 'maximizar') (w.isMaximized() ? w.unmaximize() : w.maximize());
});

// ---------------------------------------------------------------- autostart
function comandoExec() {
  if (fs.existsSync('/usr/bin/postits')) return '/usr/bin/postits';
  return `"${process.execPath}" --ozone-platform=x11 "${app.getAppPath()}"`;
}
function autostartAtivo() { return fs.existsSync(AUTOSTART_FILE); }
function definirAutostart(on) {
  data.config.autostart = !!on;
  if (on) {
    fs.mkdirSync(AUTOSTART_DIR, { recursive: true });
    fs.writeFileSync(AUTOSTART_FILE, [
      '[Desktop Entry]', 'Type=Application', 'Name=Post-its',
      'Comment=Post-its de acompanhamento de processos na borda da tela',
      `Exec=${comandoExec()}`, 'Icon=postits', 'Terminal=false',
      'X-GNOME-Autostart-enabled=true', 'X-GNOME-Autostart-Delay=4', '',
    ].join('\n'));
  } else if (fs.existsSync(AUTOSTART_FILE)) fs.unlinkSync(AUTOSTART_FILE);
  gravar();
  atualizarMenu();
}

// ---------------------------------------------------------------- marcadores
ipcMain.on('marcadores-salvar', (_e, lista) => {
  if (!Array.isArray(lista)) return;
  data.marcadores = normalizar({ marcadores: lista, postits: [] }).marcadores;
  const ids = new Set(data.marcadores.map((m) => m.id));
  data.postits.forEach((p) => { p.marcadores = p.marcadores.filter((id) => ids.has(id)); });
  mudou();
});

// ---------------------------------------------------------------- janela rápida ("folha solta")
// Uma folha em branco que aparece no meio da tela pelo atalho global; Enter cria o post-it.
const RAPIDA_W = 580, RAPIDA_H = 430;
let rapida = null, rapidaCarregada = false;
function criarRapida() {
  rapidaCarregada = false;
  rapida = new BrowserWindow({
    width: RAPIDA_W, height: RAPIDA_H, show: false, frame: false, transparent: true, backgroundColor: '#00000000',
    resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true,
    alwaysOnTop: true, hasShadow: false, title: 'Novo post-it', icon: ICON,
    webPreferences: { preload: path.join(__dirname, 'src', 'preload.js'), contextIsolation: true, sandbox: true },
  });
  rapida.loadFile(path.join(__dirname, 'src', 'rapida.html'));
  rapida.webContents.on('did-finish-load', () => { rapidaCarregada = true; rapida.webContents.send('dados', data); });
  rapida.on('closed', () => { rapida = null; });
}
function abrirRapida() {
  if (!rapida || rapida.isDestroyed()) criarRapida();
  const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const b = { x: Math.round(a.x + (a.width - RAPIDA_W) / 2), y: Math.round(a.y + Math.max(20, a.height * 0.14)), width: RAPIDA_W, height: RAPIDA_H };
  const mostrar = () => {
    if (!rapida || rapida.isDestroyed()) return;
    rapida.setBounds(b);
    rapida.webContents.send('dados', data);
    rapida.webContents.send('rapida-abrir');
    rapida.show();
    rapida.setAlwaysOnTop(true, 'floating');
    rapida.moveTop();
    rapida.focus();
    rapida.webContents.focus();
    // o Mutter às vezes recoloca a janela logo depois de mapear
    setTimeout(() => { if (rapida && !rapida.isDestroyed() && rapida.isVisible()) { rapida.setBounds(b); rapida.focus(); } }, 150);
    if (DEV) setTimeout(() => rapida && console.log('RAPIDA foco após atalho:', rapida.isFocused()), 900);
  };
  if (rapidaCarregada) mostrar(); else rapida.webContents.once('did-finish-load', () => setTimeout(mostrar, 50));
}
ipcMain.handle('rapida-criar', (_e, o = {}) => {
  const ids = new Set(data.marcadores.map((m) => m.id));
  const fluxo = data.fluxoPadrao;
  const p = novoPostit({
    titulo: String(o.titulo || '').trim() || 'Novo processo',
    subtitulo: String(o.subtitulo || '').trim(),
    tramite: String(o.tramite || '').trim(),
    cor: /^#[0-9a-f]{6}$/i.test(o.cor) ? o.cor : '#ffe873',
    grupo: data.grupos.some((g) => g.id === o.grupo) ? o.grupo : null,
    marcadores: (Array.isArray(o.marcadores) ? o.marcadores : []).filter((id) => ids.has(id)),
    atualNome: fluxo[Math.max(0, Math.min(fluxo.length - 1, Number(o.etapa) || 0))],
  });
  data.postits.push(p);
  mudou();
  return p.id;
});
ipcMain.on('rapida-esconder', () => { if (rapida && !rapida.isDestroyed()) rapida.hide(); });

// ---------------------------------------------------------------- atalho global (atalhos personalizados do GNOME)
// No Wayland um programa não consegue capturar teclas globais; o GNOME sim. Registramos um atalho
// personalizado que roda "postits --novo"; a instância aberta recebe o pedido e mostra a folha.
const KB_SCHEMA = 'org.gnome.settings-daemon.plugins.media-keys';
const KB_PATH = '/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/postits-novo/';
const KB_REL = `${KB_SCHEMA}.custom-keybinding:${KB_PATH}`;
const ATALHO_PADRAO = '<Control><Alt>n';
let atalhoTecla = null; // combinação registrada no GNOME (null = sem atalho)
const gs = (args) => new Promise((ok) => execFile('gsettings', args, { timeout: 4000 }, (err, out) => ok(err ? null : String(out).trim())));
const listaGs = (txt) => [...String(txt || '').matchAll(/'([^']*)'/g)].map((m) => m[1]);
const listaParaGs = (l) => `[${l.map((x) => `'${x}'`).join(', ')}]`;
function comandoNovo() {
  if (fs.existsSync('/usr/bin/postits')) return '/usr/bin/postits --novo';
  return `"${process.execPath}" --ozone-platform=x11 "${app.getAppPath()}" --novo`;
}
function teclaLegivel(b) {
  if (!b) return '';
  const nomes = { Control: 'Ctrl', Primary: 'Ctrl', Alt: 'Alt', Shift: 'Shift', Super: 'Super' };
  const mods = [...b.matchAll(/<([^>]+)>/g)].map((m) => nomes[m[1]] || m[1]);
  const k = b.replace(/<[^>]+>/g, '');
  return [...mods, k.length === 1 ? k.toUpperCase() : k].join('+');
}
async function lerAtalho() {
  const l = listaGs(await gs(['get', KB_SCHEMA, 'custom-keybindings']));
  if (!l.includes(KB_PATH)) { atalhoTecla = null; return; }
  atalhoTecla = listaGs(await gs(['get', KB_REL, 'binding']))[0] || null;
}
async function instalarAtalho() {
  const atual = await gs(['get', KB_SCHEMA, 'custom-keybindings']);
  if (atual === null) return false; // sem GNOME/gsettings
  const l = listaGs(atual);
  await gs(['set', KB_REL, 'name', 'Post-its: novo post-it']);
  await gs(['set', KB_REL, 'command', comandoNovo()]);
  const b = listaGs(await gs(['get', KB_REL, 'binding']))[0];
  if (!b) await gs(['set', KB_REL, 'binding', ATALHO_PADRAO]); // respeita a tecla que o usuário escolheu nas Configurações
  if (!l.includes(KB_PATH)) await gs(['set', KB_SCHEMA, 'custom-keybindings', listaParaGs([...l, KB_PATH])]);
  await lerAtalho();
  return true;
}
async function removerAtalho() {
  const l = listaGs(await gs(['get', KB_SCHEMA, 'custom-keybindings']));
  if (l.includes(KB_PATH)) await gs(['set', KB_SCHEMA, 'custom-keybindings', listaParaGs(l.filter((x) => x !== KB_PATH))]);
  for (const k of ['name', 'command', 'binding']) await gs(['reset', KB_REL, k]);
  atalhoTecla = null;
}
async function definirAtalho(on) {
  data.config.atalho = !!on;
  gravar();
  if (on) await instalarAtalho(); else await removerAtalho();
  atualizarMenu();
}

// ---------------------------------------------------------------- sincronização (Google Drive)
// Regras em SINCRONIZACAO.md. O arquivo fica na pasta escondida do app no Drive (permissão drive.appdata).
const SYNC_ESTADO = path.join(DIR, 'sincronizacao.json');    // hora, versão e conta (sem segredos)
const CRED_FILE = path.join(DIR, 'google-credenciais.json'); // cliente OAuth "App para computador"
const TOKEN_FILE = path.join(DIR, 'google-token.bin');       // autorização, cifrada pelo chaveiro do sistema
const PASTA_TESTE = DEV && process.env.POSTITS_SYNC_PASTA ? process.env.POSTITS_SYNC_PASTA : '';
let syncEst = { ultimo: null, versao: null, email: null, erro: null };
let remoto = null, syncOcupado = false, syncDeNovo = false, syncSujo = true, syncTimer = null, syncIntervalo = null;

function lerSyncEstado() {
  try { syncEst = { ...syncEst, ...JSON.parse(fs.readFileSync(SYNC_ESTADO, 'utf8')) }; } catch (_) {}
  syncEst.erro = null;
}
function gravarSyncEstado() {
  try { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(SYNC_ESTADO, JSON.stringify(syncEst, null, 2)); } catch (_) {}
}
function credencial() { try { return sync.lerCredencial(CRED_FILE); } catch (_) { return null; } }
function guardarToken(refresh) {
  const txt = JSON.stringify({ refresh_token: refresh });
  const buf = safeStorage.isEncryptionAvailable()
    ? Buffer.concat([Buffer.from('C1'), safeStorage.encryptString(txt)]) : Buffer.from(`T1${txt}`);
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(TOKEN_FILE, buf, { mode: 0o600 });
}
function lerToken() {
  try {
    const b = fs.readFileSync(TOKEN_FILE);
    const txt = b.subarray(0, 2).toString() === 'C1' ? safeStorage.decryptString(b.subarray(2)) : b.subarray(2).toString();
    return JSON.parse(txt).refresh_token || null;
  } catch (_) { return null; }
}

function prepararRemoto() {
  clearInterval(syncIntervalo); clearTimeout(syncTimer); remoto = null;
  if (PASTA_TESTE) remoto = new sync.PastaLocal(PASTA_TESTE);
  else {
    const c = credencial(), r = lerToken();
    if (c && r) remoto = new sync.GoogleDrive(c, { refresh_token: r }, null);
  }
  if (remoto) { syncIntervalo = setInterval(() => sincronizar(), 60000); agendarSync(1500); }
  atualizarMenu();
}
function agendarSync(ms = 4000, sujo = false) {
  if (sujo) syncSujo = true;
  if (!remoto) return;
  clearTimeout(syncTimer); syncTimer = setTimeout(sincronizar, ms);
}

async function sincronizar() {
  if (!remoto) return;
  if (syncOcupado) { syncDeNovo = true; return; }
  syncOcupado = true; clearTimeout(syncTimer);
  const sujo = syncSujo; syncSujo = false;
  try {
    const v = await remoto.versao();
    let R = null;
    if (v && v !== syncEst.versao) R = (await remoto.baixar()).conteudo;
    if (R) {
      const out = sync.juntar(data, R, { primeira: !syncEst.ultimo });
      if (sync.canon(out) !== sync.canon(data)) {
        data = normalizar(out);
        foto = sync.carimbar(data, null).foto; // o que veio de fora não conta como mudança daqui
        mudou();
      }
    }
    const env = sync.paraDrive(data);
    if (!v || (R ? sync.canon(env) !== sync.canon(R) : sujo)) syncEst.versao = await remoto.enviar(env);
    else syncEst.versao = v;
    syncEst.ultimo = Date.now(); syncEst.erro = null;
  } catch (e) {
    syncSujo = syncSujo || sujo;
    syncEst.erro = e.message;
    console.error('sincronização:', e.message);
  } finally {
    syncOcupado = false; gravarSyncEstado(); atualizarMenu();
    if (syncDeNovo) { syncDeNovo = false; agendarSync(1000); }
  }
}

async function escolherCredencial() {
  const r = await dialog.showOpenDialog({
    title: 'Arquivo de credenciais baixado do Google Cloud', properties: ['openFile'],
    filters: [{ name: 'Credenciais (JSON)', extensions: ['json'] }],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  try {
    const c = sync.lerCredencial(r.filePaths[0]);
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(CRED_FILE, JSON.stringify({ installed: c }, null, 2), { mode: 0o600 });
    atualizarMenu();
    return c;
  } catch (e) {
    dialog.showErrorBox('Post-its', `Esse arquivo não parece ser a credencial do tipo "App para computador".\n\n${e.message}`);
    return null;
  }
}
let entrando = false;
async function entrarNoGoogle() {
  if (entrando) return;
  const c = credencial() || await escolherCredencial();
  if (!c) return;
  entrando = true; atualizarMenu();
  try {
    const t = await sync.entrarGoogle(c, (url) => shell.openExternal(url));
    guardarToken(t.refresh_token);
    syncEst = { ultimo: null, versao: null, email: t.email, erro: null };
    gravarSyncEstado();
    syncSujo = true;
    prepararRemoto();
  } catch (e) {
    dialog.showErrorBox('Post-its', `Não consegui entrar na conta Google.\n\n${e.message}`);
  } finally { entrando = false; atualizarMenu(); }
}
async function sairDoGoogle() {
  const r = lerToken();
  try { fs.unlinkSync(TOKEN_FILE); } catch (_) {}
  syncEst = { ultimo: null, versao: null, email: null, erro: null };
  gravarSyncEstado();
  prepararRemoto();
  if (r) sync.sairGoogle(r);
}
function menuSync() {
  if (!remoto) {
    const c = credencial();
    return [
      { label: entrando ? 'Esperando o login no navegador…' : c ? 'Entrar com a conta Google…' : 'Configurar (escolher arquivo de credenciais)…', enabled: !entrando, click: () => entrarNoGoogle() },
      ...(c ? [{ label: 'Trocar arquivo de credenciais…', click: () => escolherCredencial() }] : []),
      { label: 'Como configurar…', click: () => shell.openExternal('https://github.com/magoboy/postits/blob/main/GOOGLE-DRIVE.md') },
    ];
  }
  const quando = syncEst.ultimo ? new Date(syncEst.ultimo).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : null;
  return [
    { label: PASTA_TESTE ? 'Pasta de teste' : `Conta: ${syncEst.email || 'Google'}`, enabled: false },
    { label: syncEst.erro ? `Erro: ${syncEst.erro.slice(0, 70)}` : quando ? `Última sincronização: ${quando}` : 'Ainda não sincronizou', enabled: false },
    { label: 'Sincronizar agora', enabled: !syncOcupado, click: () => sincronizar() },
    ...(syncEst.erro && /entre de novo/.test(syncEst.erro) ? [{ label: 'Entrar de novo…', click: () => entrarNoGoogle() }] : []),
    { type: 'separator' },
    { label: 'Desligar e sair da conta Google', enabled: !PASTA_TESTE, click: () => sairDoGoogle() },
  ];
}

// ---------------------------------------------------------------- bandeja
let tray = null;
function atualizarMenu() {
  if (!tray) return;
  const ds = screen.getAllDisplays();
  const pref = data.config.tela ?? 'direita';
  const telas = [
    { label: 'Monitor mais à direita', type: 'radio', checked: pref === 'direita', click: () => { data.config.tela = 'direita'; gravar(); posicionarBorda(); } },
    { label: 'Monitor principal', type: 'radio', checked: pref === 'principal', click: () => { data.config.tela = 'principal'; gravar(); posicionarBorda(); } },
    { type: 'separator' },
    ...ds.map((d, i) => ({
      label: `Monitor ${i + 1} (${d.size.width}×${d.size.height})`, type: 'radio', checked: String(pref) === String(d.id),
      click: () => { data.config.tela = d.id; gravar(); posicionarBorda(); },
    })),
  ];
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `Novo post-it${atalhoTecla ? `   (${teclaLegivel(atalhoTecla)})` : ''}`, click: () => abrirRapida() },
    { label: 'Mostrar todos', click: () => edge && edge.webContents.send('mostrar-todos') },
    { label: 'Abrir grupo', enabled: data.grupos.length > 0, submenu: data.grupos.length ? data.grupos.map((g) => ({
      label: `${g.nome || 'Sem nome'} (${data.postits.filter((p) => p.grupo === g.id).length})`,
      click: () => edge && edge.webContents.send('mostrar-grupo', g.id),
    })) : [{ label: '—', enabled: false }] },
    { label: 'Novo grupo…', click: () => { const g = novoGrupo(); data.grupos.push(g); mudou(); abrirEditor(`g:${g.id}`); } },
    { label: 'Devolver fixados à borda', enabled: data.postits.some((p) => p.fixado), click: () => { data.postits.forEach((p) => { p.fixado = null; }); mudou(); } },
    { label: 'Gerenciar post-its…', click: () => abrirEditor() },
    { type: 'separator' },
    { label: `${data.postits.length} post-it${data.postits.length === 1 ? '' : 's'} na borda`, enabled: false },
    { label: 'Tela da borda', submenu: telas },
    { label: 'Iniciar com o computador', type: 'checkbox', checked: autostartAtivo(), click: (mi) => definirAutostart(mi.checked) },
    { label: `Atalho global para novo post-it${atalhoTecla ? ` (${teclaLegivel(atalhoTecla)})` : ''}`, type: 'checkbox', checked: !!atalhoTecla, enabled: !DEV, click: (mi) => definirAtalho(mi.checked) },
    { label: `Sincronizar com Google Drive${remoto ? ' ✓' : ''}`, submenu: menuSync() },
    { label: 'Abrir pasta dos dados', click: () => shell.openPath(DIR) },
    { type: 'separator' },
    { label: 'Sair', click: () => app.quit() },
  ]));
}

function criarBandeja() {
  tray = new Tray(nativeImage.createFromPath(TRAY_ICON));
  tray.setToolTip('Post-its');
  tray.on('click', () => edge && edge.webContents.send('mostrar-todos'));
  atualizarMenu();
}

// ---------------------------------------------------------------- capturas (só para testes)
async function capturar(dest) {
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const salva = async (w, nome) => fs.writeFileSync(path.join(dest, nome), (await w.webContents.capturePage()).toPNG());
  const js = (w, c) => w.webContents.executeJavaScript(c);
  if (!data.grupos.length) {
    const g1 = novoGrupo({ nome: 'Contratos 2026', cor: '#5aa9e6' }), g2 = novoGrupo({ nome: 'Atas e convênios', cor: '#f4845f' });
    data.grupos.push(g1, g2);
    data.postits.forEach((p, i) => { p.grupo = i < 3 ? g1.id : i === 3 ? g2.id : null; });
    data.postits[1].marcadores = ['m-urgente'];
    data.postits[2].marcadores = ['m-urgente', 'm-prazo'];
    data.postits[4].marcadores = ['m-aguardando'];
    mudou();
  }
  await espera(2500);
  await salva(edge, 'm-borda.png');
  await js(edge, `document.querySelector('.pasta').dispatchEvent(new MouseEvent('mouseenter'))`);
  await espera(1200);
  await js(edge, `document.querySelectorAll('.pasta-grupo.aberto .ficha')[2].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))`);
  await espera(1000);
  await salva(edge, 'm-pasta.png');
  await js(edge, `document.querySelector('.pasta-grupo').dispatchEvent(new MouseEvent('mouseleave'))`);
  await espera(800);
  await js(edge, `document.querySelector('.grupo:not(.emgrupo) .aba').dispatchEvent(new MouseEvent('mouseenter'))`);
  await espera(1000);
  await salva(edge, 'm-aba-aberta.png');
  await js(edge, `document.querySelector('.grupo:not(.emgrupo)').dispatchEvent(new MouseEvent('mouseleave'))`);
  // ---- janela rápida
  abrirRapida();
  await espera(1200);
  console.log('RAPIDA visível?', rapida.isVisible(), 'focada?', rapida.isFocused(), 'doc foco?', await js(rapida, 'document.hasFocus()'), 'ativo:', await js(rapida, 'document.activeElement.id'), 'bounds', JSON.stringify(rapida.getBounds()));
  await salva(rapida, 'r-vazia.png');
  const antes = data.postits.length;
  await js(rapida, `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
  await espera(600);
  console.log('RAPIDA sem título não cria?', data.postits.length === antes, 'treme?', await js(rapida, `document.querySelector('#folha').classList.contains('treme')`));
  await js(rapida, `(() => {
    const put = (id, v) => { const e = document.querySelector(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
    put('#r-titulo', '5.102/2026'); put('#r-sub', 'Contrato de Limpeza 015/2026'); put('#r-tram', 'Chegou hoje, conferir documentos');
    document.querySelector('[data-cor="#ffb3c7"]').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', altKey: true, bubbles: true }));
    document.querySelectorAll('.r-band')[1].click();
    const s = document.querySelector('#r-grupo'); s.value = s.options[1].value; s.dispatchEvent(new Event('change', { bubbles: true }));
    document.querySelector('[data-et="1"]').click();
  })()`);
  await espera(900);
  await salva(rapida, 'r-preenchida.png');
  await js(rapida, `document.querySelector('#r-tram').focus(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
  await espera(220);
  await salva(rapida, 'r-voando.png');
  await espera(900);
  const novo = data.postits.at(-1);
  console.log('RAPIDA criou:', JSON.stringify({ t: novo.titulo, s: novo.subtitulo, tr: novo.tramite, cor: novo.cor, grupo: novo.grupo === data.grupos[0].id, m: novo.marcadores, etapa: novo.etapas.find((e) => e.id === novo.atual).nome }), '| janela escondida?', !rapida.isVisible());
  await salva(edge, 'm-borda-depois.png');
  // reabrir: tudo limpo, cor e grupo lembrados
  abrirRapida();
  await espera(900);
  console.log('RAPIDA reaberta limpa?', await js(rapida, `[document.querySelector('#r-titulo').value, document.querySelectorAll('.r-band.on').length, document.querySelector('#r-grupo').value !== '', document.activeElement.id].join('|')`));
  await js(rapida, `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await espera(500);
  console.log('RAPIDA Esc escondeu?', !rapida.isVisible());
  // ---- editor
  abrirEditor(novo.id);
  await espera(2200);
  await salva(editor, 'm-editor.png');
  await js(editor, `document.querySelector('#f-marc [data-m="m-revisar"]').click()`);
  await espera(800);
  console.log('EDITOR marcou Revisar?', JSON.stringify(data.postits.at(-1).marcadores));
  await js(editor, `document.querySelector('#f-marc-editar').click()`);
  await espera(600);
  await js(editor, `(() => { const i = document.querySelector('#marc-lista li[data-id="m-prazo"] .marc-nome'); i.value = 'Prazo curto'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await espera(900);
  await salva(editor, 'm-editor-marcadores.png');
  console.log('EDITOR renomeou?', data.marcadores.find((m) => m.id === 'm-prazo').nome, '| na borda:', await js(edge, `[...document.querySelectorAll('.band')].map(b => b.textContent).join(',')`));
  await js(editor, `(() => { const b = document.querySelector('#marc-lista li[data-id="m-aguardando"] .marc-apagar'); b.click(); b.click(); })()`);
  await espera(900);
  console.log('EDITOR apagou Aguardando?', !data.marcadores.some((m) => m.id === 'm-aguardando'), 'post-it limpo?', JSON.stringify(data.postits[4].marcadores));
  data.postits[2].fixado = { x: 200, y: 200 }; mudou();
  await espera(2000);
  const wf = fixados.get(data.postits[2].id);
  console.log('FIXADO com bandeiras:', JSON.stringify(wf.getBounds()));
  await salva(wf, 'm-fixado.png');
  await salva(editor, 'm-editor-2.png');
  editor.close();
  edge.webContents.send('mostrar-todos');
  await espera(1800);
  await salva(edge, 'm-todos.png');
  app.quit();
}

// ---------------------------------------------------------------- ciclo de vida
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => (argv.includes('--novo') ? abrirRapida() : abrirEditor()));
  app.whenReady().then(() => {
    data = carregar();
    tirarFoto();
    lerSyncEstado();
    if (!fs.existsSync(FILE)) gravarAgora();
    // primeira execução: liga o início automático (pode ser desligado no menu)
    if (data.config.autostart === undefined) definirAutostart(true);
    else if (data.config.autostart && !autostartAtivo()) definirAutostart(true);
    criarBorda();
    criarBandeja();
    prepararRemoto();
    sincronizarFixados();
    for (const ev of ['display-added', 'display-removed', 'display-metrics-changed'])
      screen.on(ev, () => { posicionarBorda(); atualizarMenu(); });
    criarRapida(); // fica pronta, escondida, para o atalho abrir na hora
    if (!DEV && data.config.atalho !== false) instalarAtalho().then(atualizarMenu);
    else if (!DEV) lerAtalho().then(atualizarMenu);
    if (process.argv.includes('--gerenciar')) abrirEditor();
    if (process.argv.includes('--novo')) abrirRapida();
    if (DEV && process.env.POSTITS_CAPTURA) capturar(process.env.POSTITS_CAPTURA);
    if (DEV && process.env.POSTITS_SYNC_ROTEIRO) {
      require('./test/roteiro-sync')(process.env.POSTITS_SYNC_ROTEIRO, { get data() { return data; }, mudou, sincronizar, sair: () => app.quit() });
    }
  });
  app.on('window-all-closed', () => {}); // continua vivo na bandeja
  app.on('before-quit', () => { if (saveTimer) gravarAgora(); });
}
