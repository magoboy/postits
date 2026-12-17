// Janela rápida "folha solta": um post-it em branco que aparece pelo atalho global.
(() => {
  const api = window.postits;
  const $ = (s) => document.querySelector(s);
  const PALETA = [
    ['#ffe873', 'Amarelo'], ['#ffc078', 'Laranja'], ['#ffb3c7', 'Rosa'], ['#d7bdf5', 'Lilás'],
    ['#a8d8f5', 'Azul'], ['#b2f0d8', 'Menta'], ['#c8ec9c', 'Verde'],
  ];
  let dados = { grupos: [], marcadores: [], fluxoPadrao: [] };
  // cor e grupo ficam lembrados entre uma folha e outra; marcadores e textos começam limpos
  let cor = '#ffe873', grupo = '', etapa = 0;
  const marcados = new Set();
  let criando = false;

  $('#r-seta').innerHTML = Card.SETA;

  const hojeCurto = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };

  // ------------------------------------------------------------ desenho
  function pintarCor() {
    const n = $('#nota');
    n.style.setProperty('--cor', cor);
    n.style.setProperty('--cor2', Card.corEscura(cor));
    const livre = !PALETA.some(([c]) => c === cor);
    $('#r-cores').innerHTML = PALETA.map(([c, nome]) => `<button class="${c === cor ? 'sel' : ''}" data-cor="${c}" title="${nome}" tabindex="-1" style="--c:${c};--c2:${Card.corEscura(c)}"></button>`).join('')
      + `<label class="${livre ? 'sel' : ''}" title="Cor livre"><input type="color" id="r-cor-livre" tabindex="-1" value="${cor}"></label>`;
  }

  function pintarGrupos() {
    const sel = $('#r-grupo');
    if (grupo && !dados.grupos.some((g) => g.id === grupo)) grupo = '';
    sel.innerHTML = '<option value="">Sem grupo</option>'
      + dados.grupos.map((g) => `<option value="${Card.esc(g.id)}"${g.id === grupo ? ' selected' : ''}>${Card.esc(g.nome) || 'Sem nome'}</option>`).join('');
    const g = dados.grupos.find((x) => x.id === grupo);
    $('#r-gfita').style.setProperty('--gcor', g ? g.cor : '#c9b98a');
  }

  function pintarMarcadores() {
    for (const id of [...marcados]) if (!dados.marcadores.some((m) => m.id === id)) marcados.delete(id);
    $('#r-bands').innerHTML = dados.marcadores.map((m, i) => `<button class="r-band${marcados.has(m.id) ? ' on' : ''}" data-m="${Card.esc(m.id)}" tabindex="-1"
      title="${marcados.has(m.id) ? 'Tirar' : 'Colar'} o marcador “${Card.esc(m.nome)}”${i < 9 ? ` (Alt+${i + 1})` : ''}" style="--m:${Card.esc(m.cor)}">
      <span>${Card.esc(m.nome)}</span>${i < 9 ? `<kbd>${i + 1}</kbd>` : ''}</button>`).join('');
  }

  function pintarEtapas() {
    const f = dados.fluxoPadrao || [];
    etapa = Math.min(etapa, Math.max(0, f.length - 1));
    $('#r-etapas').innerHTML = `<span class="rot-et">Etapa</span>${f.map((n, i) => `${i ? '<span class="sep-et">›</span>' : ''}<button data-et="${i}" tabindex="-1" class="${i === etapa ? 'atual' : ''}" title="Começar nesta etapa">${Card.esc(n)}</button>`).join('')}`;
  }

  function pintarTudo() { pintarCor(); pintarGrupos(); pintarMarcadores(); pintarEtapas(); $('#r-data').textContent = hojeCurto(); }

  // ------------------------------------------------------------ ações
  function alternar(id) {
    if (marcados.has(id)) marcados.delete(id); else marcados.add(id);
    const b = document.querySelector(`.r-band[data-m="${CSS.escape(id)}"]`);
    if (b) b.classList.toggle('on', marcados.has(id));
  }

  function abrir() {
    criando = false;
    document.body.classList.remove('voando', 'saindo', 'alt');
    for (const id of ['#r-titulo', '#r-sub', '#r-tram']) $(id).value = '';
    $('#r-titulo').classList.remove('falta');
    marcados.clear(); etapa = 0;
    pintarTudo();
    document.body.classList.remove('entrando'); void document.body.offsetWidth;
    document.body.classList.add('entrando');
    setTimeout(() => document.body.classList.remove('entrando'), 800);
    setTimeout(() => $('#r-titulo').focus(), 20);
  }

  function esconder() {
    document.body.classList.add('saindo');
    setTimeout(() => { api.esconderRapida(); document.body.classList.remove('saindo'); }, 170);
  }

  async function criar() {
    if (criando) return;
    const titulo = $('#r-titulo').value.trim();
    if (!titulo) {
      const f = $('#folha');
      f.classList.remove('treme'); void f.offsetWidth; f.classList.add('treme');
      $('#r-titulo').classList.add('falta');
      $('#r-titulo').focus();
      return;
    }
    criando = true;
    await api.criarRapido({
      titulo, subtitulo: $('#r-sub').value, tramite: $('#r-tram').value,
      cor, grupo: grupo || null, marcadores: dados.marcadores.filter((m) => marcados.has(m.id)).map((m) => m.id), etapa,
    });
    document.body.classList.add('voando'); // a folha voa para a borda
    setTimeout(() => { api.esconderRapida(); document.body.classList.remove('voando'); criando = false; }, 560);
  }

  // ------------------------------------------------------------ eventos
  $('#r-cores').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-cor]');
    if (b) { cor = b.dataset.cor; pintarCor(); }
  });
  $('#r-cores').addEventListener('input', (ev) => {
    if (ev.target.id !== 'r-cor-livre') return;
    cor = ev.target.value;
    const n = $('#nota'); n.style.setProperty('--cor', cor); n.style.setProperty('--cor2', Card.corEscura(cor));
  });
  $('#r-cores').addEventListener('change', (ev) => { if (ev.target.id === 'r-cor-livre') pintarCor(); });
  $('#r-grupo').addEventListener('change', (ev) => { grupo = ev.target.value; pintarGrupos(); });
  $('#r-bands').addEventListener('click', (ev) => { const b = ev.target.closest('[data-m]'); if (b) alternar(b.dataset.m); });
  $('#r-etapas').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-et]');
    if (b) { etapa = Number(b.dataset.et); pintarEtapas(); }
  });
  $('#r-titulo').addEventListener('input', () => $('#r-titulo').classList.remove('falta'));

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Alt') document.body.classList.add('alt');
    if (ev.key === 'Escape') { ev.preventDefault(); esconder(); return; }
    if (ev.key === 'Enter' && !ev.isComposing && ev.target.tagName !== 'SELECT') { ev.preventDefault(); criar(); return; }
    if (ev.altKey && /^[1-9]$/.test(ev.key)) {
      const m = dados.marcadores[Number(ev.key) - 1];
      if (m) { ev.preventDefault(); alternar(m.id); }
    }
  });
  document.addEventListener('keyup', (ev) => { if (ev.key === 'Alt') document.body.classList.remove('alt'); });
  window.addEventListener('blur', () => document.body.classList.remove('alt'));

  api.aoReceberDados((d) => {
    dados = d;
    Card.usarMarcadores(d.marcadores);
    document.fonts.ready.then(pintarTudo);
  });
  api.aoAbrirRapida(() => document.fonts.ready.then(abrir));
})();
