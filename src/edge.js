// Janela da borda: abas e pastas recolhidas, deslizar ao passar o mouse e "mostrar todos".
//
// Post-its sem grupo têm uma aba própria. Os de um grupo ficam guardados numa pasta parda:
// mouse na pasta abre o fichário (fichas compactas); mouse numa ficha faz o post-it inteiro
// saltar ao lado do fichário.
(() => {
  const api = window.postits;
  const palco = document.getElementById('palco');
  const ABA_HIT = 30, PASTA_HIT = 36, SOMBRA = 26;
  const notas = new Map();   // id do post-it -> { el, aba, cartao, p, gid, fechando, soltando }
  const pastas = new Map();  // id do grupo   -> { el, tab, fich, g, postits, chave, fechando }
  let dados = { grupos: [], postits: [] };
  let aberto = null;         // id do post-it aberto
  let pastaAberta = null;    // id do grupo aberto
  let fichaSob = null;       // ficha com o mouse em cima
  let modoTodos = false;
  let timerAbrir = null, timerFechar = null, timerTodos = null, entrouTodos = false;
  let timerPasta = null, timerPop = null, timerPastaSozinha = null, entrouPasta = false;
  let primeiraVez = true;
  let chaveMarc = '';

  const H = () => window.innerHeight;
  const W = () => window.innerWidth;
  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

  // ------------------------------------------------------------ geometria
  // Itens da borda, de cima para baixo: uma pasta por grupo (com post-its) e depois as abas soltas.
  function itensDaBorda() {
    const out = [];
    for (const s of Card.secoes(dados)) {
      if (s.grupo) { if (s.postits.length) out.push({ tipo: 'pasta', id: s.grupo.id, n: s.postits.length }); }
      else s.postits.forEach((p) => out.push({ tipo: 'aba', id: p.id }));
    }
    return out;
  }

  function slots(itens) {
    const gap = 8;
    const desejo = itens.map((it) => (it.tipo === 'pasta' ? Math.min(196, 128 + 14 * it.n) : 118));
    const minimo = itens.map((it) => (it.tipo === 'pasta' ? 84 : 46));
    const util = H() * 0.82 - gap * Math.max(0, itens.length - 1);
    const soma = desejo.reduce((a, b) => a + b, 0) || 1;
    const k = Math.min(1, util / soma);
    const alt = desejo.map((d, i) => Math.max(minimo[i], Math.floor(d * k)));
    const total = alt.reduce((a, b) => a + b, 0) + gap * Math.max(0, itens.length - 1);
    let y = Math.max(16, Math.round((H() - total) * 0.36));
    return alt.map((h) => { const s = { top: y, h }; y += h + gap; return s; });
  }

  function topoCartao(g, topAba) {
    const ch = g.cartao.offsetHeight;
    return Math.max(14, Math.min(H() - ch - 18, topAba - 18));
  }

  // ordem de exibição no "mostrar todos": grupos primeiro, depois os soltos
  const ordemTodos = () => Card.secoes(dados).flatMap((s) => s.postits);

  function layoutTodos() {
    const lista = ordemTodos().filter((p) => !p.fixado).map((p) => notas.get(p.id)).filter(Boolean);
    const alturas = lista.map((g) => g.cartao.offsetHeight);
    const soma = alturas.reduce((a, b) => a + b, 0);
    const n = lista.length;
    let gap = 16;
    const livre = H() - 36;
    if (soma + gap * (n - 1) > livre) gap = n > 1 ? (livre - soma) / (n - 1) : 0; // sobrepõe como pilha
    let y = Math.max(18, (H() - (soma + gap * (n - 1))) / 2);
    lista.forEach((g, i) => { g.cartao.style.top = `${Math.round(y)}px`; g.el.style.setProperty('--t', i); y += alturas[i] + gap; });
  }

  function retangulo(el, folga) {
    return { x: el.offsetLeft - folga, y: el.offsetTop - folga, width: el.offsetWidth + folga * 2, height: el.offsetHeight + folga * 2 };
  }

  function atualizarForma() {
    const rects = [];
    for (const P of pastas.values()) {
      if (!modoTodos) rects.push({ x: W() - PASTA_HIT, y: P.tab.offsetTop - 6, width: PASTA_HIT, height: P.tab.offsetHeight + 10 });
      if (!modoTodos && (P.el.classList.contains('aberto') || P.fechando)) rects.push(retangulo(P.fich, SOMBRA));
    }
    for (const g of notas.values()) {
      if (!modoTodos && !g.gid) rects.push({ x: W() - ABA_HIT, y: g.aba.offsetTop - 6, width: ABA_HIT, height: g.aba.offsetHeight + 10 });
      if (g.p.fixado && !g.soltando) continue;
      if (modoTodos || g.el.classList.contains('aberto') || g.fechando) {
        const r = retangulo(g.cartao, SOMBRA);
        const b = g.cartao.querySelector('.bands'); // bandeirinhas para fora do papel, à esquerda
        if (b) { r.x -= b.offsetWidth; r.width += b.offsetWidth; }
        rects.push(r);
      }
    }
    api.definirForma(rects.map((r) => {
      const x = Math.max(0, r.x), y = Math.max(0, r.y);
      return { x, y, width: Math.min(W(), r.x + r.width) - x, height: Math.min(H(), r.y + r.height) - y };
    }).filter((r) => r.width > 0 && r.height > 0));
  }

  // ------------------------------------------------------------ post-its (aba + cartão)
  function criarNota() {
    const el = document.createElement('div');
    el.className = 'grupo';
    el.innerHTML = `<div class="aba"><span class="aba-pontas"></span><span class="aba-ponto"></span><span class="aba-alf">${Card.ALFINETE}</span><span class="aba-txt"></span></div><div class="cartao"></div>`;
    const g = { el, aba: el.querySelector('.aba'), cartao: el.querySelector('.cartao'), p: null, gid: null, fechando: false };

    g.aba.addEventListener('click', () => { if (g.p.fixado) api.chamarFixado(g.p.id); });
    g.aba.addEventListener('mouseenter', () => {
      if (modoTodos || g.p.fixado || g.gid) return;
      clearTimeout(timerAbrir);
      timerAbrir = setTimeout(() => { fecharPasta(pastaAberta, true); abrir(g.p.id); }, 70);
    });
    g.aba.addEventListener('mouseleave', () => clearTimeout(timerAbrir));
    el.addEventListener('mouseenter', () => {
      if (aberto === g.p.id) clearTimeout(timerFechar);
      if (g.gid && pastaAberta === g.gid) clearTimeout(timerPasta);
    });
    el.addEventListener('mouseleave', () => {
      if (modoTodos || aberto !== g.p.id) return;
      clearTimeout(timerFechar);
      timerFechar = setTimeout(() => fechar(g.p.id), 180);
      if (g.gid) agendarFecharPasta();
    });
    g.cartao.addEventListener('click', (ev) => {
      const ed = ev.target.closest('.btn-editar');
      if (ed) { api.abrirEditor(g.p.id); return; }
      if (ev.target.closest('.btn-fixar')) {
        // o post-it se solta exatamente de onde está; a borda só o esconde quando a janela fixa aparecer
        const r = g.cartao.getBoundingClientRect();
        g.soltando = true;
        api.fixar(g.p.id, { x: Math.round(r.left), y: Math.round(r.top) });
        return;
      }
      const et = ev.target.closest('[data-etapa]');
      if (et && !et.classList.contains('atual')) { g.mudou = true; api.marcarAtual(g.p.id, et.dataset.etapa); }
    });
    g.cartao.addEventListener('dblclick', (ev) => { if (!ev.target.closest('[data-etapa]')) api.abrirEditor(g.p.id); });
    g.cartao.addEventListener('transitionend', (ev) => {
      if (ev.target === g.cartao && ev.propertyName === 'transform' && g.fechando) { g.fechando = false; atualizarForma(); }
    });
    return g;
  }

  // ------------------------------------------------------------ pastas (grupos)
  function criarPasta() {
    const el = document.createElement('div');
    el.className = 'pasta-grupo';
    el.innerHTML = `<div class="pasta"><span class="pasta-pontas"></span><span class="pasta-cont"></span><span class="pasta-nome"></span></div><div class="fichario"></div>`;
    const P = { el, tab: el.querySelector('.pasta'), fich: el.querySelector('.fichario'), g: null, postits: [], chave: '', fechando: false };

    P.tab.addEventListener('mouseenter', () => {
      if (modoTodos) return;
      clearTimeout(timerAbrir);
      timerAbrir = setTimeout(() => abrirPasta(P.g.id), 80);
    });
    P.tab.addEventListener('mouseleave', () => clearTimeout(timerAbrir));
    el.addEventListener('mouseenter', () => { if (pastaAberta === P.g.id) { clearTimeout(timerPasta); entrouPasta = true; } });
    el.addEventListener('mouseleave', () => { if (pastaAberta === P.g.id) agendarFecharPasta(); });

    // fichas: passar o mouse faz o post-it saltar ao lado
    P.fich.addEventListener('mouseover', (ev) => {
      const f = ev.target.closest('.ficha');
      const id = f ? f.dataset.id : null;
      if (id === fichaSob) return;
      fichaSob = id;
      clearTimeout(timerPop);
      if (id) {
        clearTimeout(timerFechar);
        timerPop = setTimeout(() => saltar(id), aberto ? 50 : 120);
      } else if (aberto) agendarFecharPop();
    });
    P.fich.addEventListener('mouseleave', () => { fichaSob = null; clearTimeout(timerPop); if (aberto) agendarFecharPop(); });
    P.fich.addEventListener('click', (ev) => {
      if (ev.target.closest('.btn-grupo')) { api.abrirEditor(`g:${P.g.id}`); return; }
      if (ev.target.closest('.nova-ficha')) { api.novoPostit(P.g.id).then((id) => api.abrirEditor(id)); return; }
      const f = ev.target.closest('.ficha');
      if (f) {
        const p = dados.postits.find((x) => x.id === f.dataset.id);
        if (p && p.fixado) api.chamarFixado(p.id);
        else if (p) saltar(p.id);
      }
    });
    P.fich.addEventListener('dblclick', (ev) => { const f = ev.target.closest('.ficha'); if (f) api.abrirEditor(f.dataset.id); });
    P.fich.addEventListener('transitionend', (ev) => {
      if (ev.target === P.fich && ev.propertyName === 'transform' && P.fechando) { P.fechando = false; atualizarForma(); }
    });
    return P;
  }

  function marcarFichaAtiva() {
    for (const P of pastas.values()) P.fich.querySelectorAll('.ficha').forEach((f) => f.classList.toggle('ativa', f.dataset.id === aberto));
  }

  function topoFichario(P) {
    const h = P.fich.offsetHeight;
    return limitar(P.tab.offsetTop - 34, 12, Math.max(12, H() - h - 16));
  }

  function abrirPasta(gid) {
    const P = pastas.get(gid);
    if (!P || modoTodos) return;
    clearTimeout(timerPasta); clearTimeout(timerFechar);
    if (aberto) fechar(aberto, true);
    if (pastaAberta && pastaAberta !== gid) fecharPasta(pastaAberta, true);
    pastaAberta = gid;
    P.fechando = false;
    P.fich.style.setProperty('--max-h', `${H() - 28}px`);
    P.fich.style.top = `${topoFichario(P)}px`;
    P.el.classList.add('aberto', 'abrindo');
    clearTimeout(P.tAbrindo);
    P.tAbrindo = setTimeout(() => P.el.classList.remove('abrindo'), 1100);
    atualizarForma();
  }

  function fecharPasta(gid, rapido) {
    const P = pastas.get(gid);
    if (pastaAberta === gid) pastaAberta = null;
    if (!P || !P.el.classList.contains('aberto')) return;
    clearTimeout(timerPop); fichaSob = null;
    if (aberto && notas.get(aberto)?.gid === gid) fechar(aberto, true);
    P.fechando = true;
    P.el.classList.remove('aberto', 'abrindo');
    setTimeout(() => { if (P.fechando) { P.fechando = false; atualizarForma(); } }, rapido ? 320 : 440);
    atualizarForma();
  }

  function agendarFecharPasta() {
    if (!pastaAberta) return;
    clearTimeout(timerPasta);
    const gid = pastaAberta;
    timerPasta = setTimeout(() => fecharPasta(gid), 260);
  }
  function agendarFecharPop() {
    clearTimeout(timerFechar);
    const id = aberto;
    timerFechar = setTimeout(() => { if (aberto === id) fechar(id); }, 200);
  }

  // o post-it inteiro sai de trás do fichário, na altura da ficha
  function saltar(id) {
    const g = notas.get(id);
    if (!g || g.p.fixado || pastaAberta !== g.gid) return;
    const f = pastas.get(g.gid)?.fich.querySelector(`.ficha[data-id="${CSS.escape(id)}"]`);
    const r = f ? f.getBoundingClientRect() : { top: 40 };
    abrir(id, limitar(r.top - 16, 14, H() - g.cartao.offsetHeight - 18));
  }

  // ------------------------------------------------------------ desenho
  function render() {
    Card.usarMarcadores(dados.marcadores);
    const cm = JSON.stringify(dados.marcadores || []);
    const marcMudou = cm !== chaveMarc; chaveMarc = cm;
    const novosNaPasta = new Set();
    const ids = new Set(dados.postits.map((p) => p.id));
    for (const [id, g] of notas) if (!ids.has(id)) { g.el.remove(); notas.delete(id); if (aberto === id) aberto = null; }

    const itens = itensDaBorda();
    const pos = slots(itens);
    const posDe = new Map(itens.map((it, i) => [it.id, { ...pos[i], i }]));
    const visiveis = new Set(itens.filter((it) => it.tipo === 'pasta').map((it) => it.id));
    for (const [gid, P] of pastas) if (!visiveis.has(gid)) { P.el.remove(); pastas.delete(gid); if (pastaAberta === gid) pastaAberta = null; }

    // pastas
    for (const s of Card.secoes(dados)) {
      if (!s.grupo || !visiveis.has(s.grupo.id)) continue;
      const gr = s.grupo;
      let P = pastas.get(gr.id);
      if (!P) {
        P = criarPasta();
        pastas.set(gr.id, P);
        if (!primeiraVez) { P.el.classList.add('novo'); setTimeout(() => P.el.classList.remove('novo'), 3200); }
      }
      palco.appendChild(P.el);
      const { top, h, i } = posDe.get(gr.id);
      P.g = gr; P.postits = s.postits;
      P.el.style.setProperty('--i', i);
      P.el.style.setProperty('--gcor', gr.cor);
      P.tab.style.top = `${top}px`;
      P.tab.style.height = `${h}px`;
      const fix = s.postits.filter((p) => p.fixado).length;
      P.tab.title = `${gr.nome} — ${Card.plural(s.postits.length, 'post-it', 'post-its')}${fix ? ` (${fix} na tela)` : ''}`;
      P.tab.querySelector('.pasta-cont').textContent = s.postits.length;
      P.tab.querySelector('.pasta-nome').textContent = gr.nome || 'Sem nome';
      P.tab.querySelector('.pasta-pontas').innerHTML = Card.pontasHTML(Card.marcadoresUniao(s.postits));
      const chave = JSON.stringify([gr, s.postits, cm]);
      if (chave !== P.chave) {
        const rolagem = P.fich.querySelector('.fichas')?.scrollTop || 0;
        P.fich.innerHTML = Card.ficharioHTML(gr, s.postits, { interativo: true });
        const fl = P.fich.querySelector('.fichas'); if (fl) fl.scrollTop = rolagem;
        P.chave = chave;
        if (pastaAberta === gr.id) P.fich.style.top = `${topoFichario(P)}px`;
      }
    }

    // post-its
    const grupoVisivel = (p) => (p.grupo && visiveis.has(p.grupo) ? p.grupo : null);
    dados.postits.forEach((p, k) => {
      let g = notas.get(p.id);
      if (!g) {
        g = criarNota();
        notas.set(p.id, g);
        if (!primeiraVez && !grupoVisivel(p)) { g.el.classList.add('novo'); setTimeout(() => g.el.classList.remove('novo'), 3200); }
        if (!primeiraVez && grupoVisivel(p)) novosNaPasta.add(grupoVisivel(p));
      }
      palco.appendChild(g.el); // mantém a ordem
      const muda = marcMudou || JSON.stringify({ ...g.p, fixado: !!g.p?.fixado }) !== JSON.stringify({ ...p, fixado: !!p.fixado });
      if (g.p && g.p.fixado && !p.fixado) {
        g.el.classList.add('voltou'); setTimeout(() => g.el.classList.remove('voltou'), 1800);
        const P = pastas.get(grupoVisivel(p));
        if (P) { P.el.classList.add('voltou'); setTimeout(() => P.el.classList.remove('voltou'), 1800); }
      }
      g.el.classList.toggle('fixado', !!p.fixado);
      if (p.fixado && !g.soltando && (aberto === p.id || modoTodos)) esconderJa(g);
      const gid = grupoVisivel(p);
      if (gid !== g.gid && aberto === p.id && !modoTodos) fechar(p.id, true);
      g.gid = gid;
      g.el.classList.toggle('emgrupo', !!gid);
      g.p = p;
      g.el.style.setProperty('--cor', p.cor);
      g.el.style.setProperty('--cor2', Card.corEscura(p.cor));
      if (!gid) {
        const { top, h, i } = posDe.get(p.id);
        g.el.style.setProperty('--i', i);
        g.aba.style.top = `${top}px`;
        g.aba.style.height = `${h}px`;
        g.aba.title = p.fixado ? `${p.titulo} — fixado na tela (clique para encontrá-lo)` : `${p.titulo} — ${p.subtitulo}`;
        g.aba.querySelector('.aba-txt').textContent = p.titulo;
        g.aba.querySelector('.aba-pontas').innerHTML = Card.pontasHTML(Card.marcadoresDe(p));
      } else g.el.style.setProperty('--i', k);
      if (muda) {
        g.cartao.innerHTML = Card.cardHTML(p, { interativo: true });
        Card.ajustar(g.cartao);
        if (g.mudou) { g.cartao.classList.add('mudou'); setTimeout(() => g.cartao.classList.remove('mudou'), 600); g.mudou = false; }
      }
    });
    // post-it novo dentro de um grupo: a pasta dá uma sacudida para avisar
    for (const gid of novosNaPasta) {
      const P = pastas.get(gid);
      if (P) { P.el.classList.remove('voltou'); void P.el.offsetWidth; P.el.classList.add('voltou'); setTimeout(() => P.el.classList.remove('voltou'), 1800); }
    }
    primeiraVez = false;
    marcarFichaAtiva();
    posicionarCartoes();
    atualizarForma();
  }

  // some com o cartão da borda sem animação (a janela fixa já está no mesmo lugar)
  function esconderJa(g) {
    g.cartao.classList.add('sem-anim');
    g.el.classList.remove('aberto');
    g.fechando = false; g.soltando = false;
    if (aberto === g.p.id) aberto = null;
    void g.cartao.offsetWidth;
    requestAnimationFrame(() => g.cartao.classList.remove('sem-anim'));
    marcarFichaAtiva();
    atualizarForma();
  }
  api.aoFixadoPronto((id) => { const g = notas.get(id); if (g) esconderJa(g); });

  function posicionarCartoes() {
    if (modoTodos) { layoutTodos(); return; }
    for (const g of notas.values()) if (!g.gid && aberto !== g.p.id) g.cartao.style.top = `${topoCartao(g, g.aba.offsetTop)}px`;
  }

  // ------------------------------------------------------------ abrir / fechar
  function abrir(id, top) {
    clearTimeout(timerFechar);
    if (aberto && aberto !== id) fechar(aberto, true);
    const g = notas.get(id);
    if (!g) return;
    aberto = id;
    g.fechando = false;
    g.cartao.style.top = `${top ?? topoCartao(g, g.aba.offsetTop)}px`;
    g.el.classList.add('aberto');
    marcarFichaAtiva();
    atualizarForma(); // aumenta a área clicável antes da animação começar
  }

  function fechar(id, rapido) {
    const g = notas.get(id);
    if (aberto === id) aberto = null;
    marcarFichaAtiva();
    if (!g || !g.el.classList.contains('aberto')) return;
    g.fechando = true;
    g.el.classList.remove('aberto');
    // segurança caso o transitionend não chegue
    setTimeout(() => { if (g.fechando) { g.fechando = false; atualizarForma(); } }, rapido ? 320 : 420);
  }

  // troca de modo sem deixar os cartões "voarem" de um lugar para o outro
  function trocarModo(todos) {
    palco.classList.add('troca');
    palco.classList.toggle('todos', todos);
    void palco.offsetWidth;
    palco.classList.remove('troca');
  }

  function mostrarTodos() {
    clearTimeout(timerTodos);
    if (aberto) fechar(aberto, true);
    if (pastaAberta) fecharPasta(pastaAberta, true);
    modoTodos = true; entrouTodos = false;
    trocarModo(true);
    layoutTodos();
    for (const g of notas.values()) if (!g.p.fixado) g.el.classList.add('aberto');
    atualizarForma();
    timerTodos = setTimeout(() => { if (!entrouTodos) esconderTodos(); }, 9000);
  }

  function esconderTodos() {
    clearTimeout(timerTodos);
    if (!modoTodos) return;
    modoTodos = false;
    for (const g of notas.values()) { g.el.classList.remove('aberto'); g.fechando = true; }
    setTimeout(() => {
      trocarModo(false);
      for (const g of notas.values()) g.fechando = false;
      posicionarCartoes();
      atualizarForma();
    }, 450);
    atualizarForma();
  }

  // pedido do menu: abre a pasta de um grupo e fecha sozinha se o mouse não for até ela
  function mostrarGrupo(gid) {
    if (modoTodos) esconderTodos();
    if (!pastas.has(gid)) return;
    entrouPasta = false;
    abrirPasta(gid);
    clearTimeout(timerPastaSozinha);
    timerPastaSozinha = setTimeout(() => { if (!entrouPasta && pastaAberta === gid) fecharPasta(gid); }, 9000);
  }

  palco.addEventListener('mouseover', () => { if (modoTodos) { entrouTodos = true; clearTimeout(timerTodos); } });
  document.documentElement.addEventListener('mouseleave', () => {
    if (modoTodos && entrouTodos) timerTodos = setTimeout(esconderTodos, 350);
  });
  document.documentElement.addEventListener('mouseenter', () => { if (modoTodos) clearTimeout(timerTodos); });

  // ------------------------------------------------------------ ligações
  api.aoReceberDados((d) => { dados = d; document.fonts.ready.then(render); });
  api.aoLayout(() => requestAnimationFrame(() => { posicionarCartoes(); render(); }));
  api.aoMostrarTodos(() => (modoTodos ? esconderTodos() : mostrarTodos()));
  api.aoMostrarGrupo((gid) => mostrarGrupo(gid));
  window.addEventListener('resize', () => render());
})();
