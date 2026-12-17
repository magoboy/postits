// Editor / gerenciador de post-its.
(() => {
  const api = window.postits;
  const { esc, corEscura, SETA } = Card;
  const $ = (s, r = document) => r.querySelector(s);

  const PALETA = [
    ['#ffe873', 'Amarelo'], ['#ffc078', 'Laranja'], ['#ffb3c7', 'Rosa'], ['#d7bdf5', 'Lilás'],
    ['#a8d8f5', 'Azul'], ['#b2f0d8', 'Menta'], ['#c8ec9c', 'Verde'],
  ];

  // cores da fita do grupo (mais vivas que as do papel, para destacar na pasta parda)
  const CORES_GRUPO = [
    ['#5aa9e6', 'Azul'], ['#f4845f', 'Coral'], ['#f2b632', 'Mostarda'], ['#6cc08b', 'Verde'],
    ['#b48ee0', 'Lilás'], ['#ef6f9a', 'Rosa'], ['#8d99ae', 'Cinza'],
  ];

  let dados = null;
  let selId = new URLSearchParams(location.search).get('sel') || null; // id do post-it, ou "g:<id>" para um grupo
  let p = null;            // cópia local do post-it em edição
  let gr = null;           // cópia local do grupo em edição
  let timerSalvar = null, pendente = false;
  let timerGrupo = null, pendenteG = false;
  const ehGrupo = (id) => typeof id === 'string' && id.startsWith('g:');
  const nomeGrupo = (id) => { const g = dados.grupos.find((x) => x.id === id); return g ? g.nome || 'Sem nome' : ''; };
  // espera os dados novos chegarem do processo principal
  const esperar = (cond) => new Promise((ok) => { const t = setInterval(() => { if (cond()) { clearInterval(t); ok(); } }, 30); setTimeout(() => clearInterval(t), 4000); });
  const digitando = () => {
    const a = document.activeElement;
    return $('#form').contains(a) && a.matches('input:not([type=checkbox]):not([type=color]), textarea');
  };

  const hoje = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const novoIdEtapa = () => `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  // ------------------------------------------------------------ salvar
  function salvar() {
    pendente = true;
    clearTimeout(timerSalvar);
    timerSalvar = setTimeout(() => {
      pendente = false;
      api.salvarPostit(clone(p));
      mostrarSalvo();
    }, 220);
    renderLista();
    renderPrevia();
  }
  function salvarGrupo() {
    pendenteG = true;
    clearTimeout(timerGrupo);
    timerGrupo = setTimeout(() => { pendenteG = false; api.salvarGrupo(clone(gr)); mostrarSalvo(); }, 220);
    renderLista();
    renderPrevia();
  }
  function mostrarSalvo() {
    const s = $('#salvo');
    if (s) { s.classList.add('vis'); clearTimeout(s._t); s._t = setTimeout(() => s.classList.remove('vis'), 1400); }
  }
  function marcarMudanca() { p.data = hoje(); const d = $('#f-data'); if (d) d.value = p.data; }

  // ------------------------------------------------------------ lista
  function itemHTML(x, i, n, corGrupo) {
    const emGrupo = !!corGrupo;
    const at = x.etapas.find((e) => e.id === x.atual);
    return `<li class="item${emGrupo ? ' em-grupo' : ''}${x.id === selId ? ' sel' : ''}${x.fixado ? ' fixado' : ''}" title="${x.fixado ? 'Fixado na tela' : ''}" data-id="${esc(x.id)}" style="--cor:${esc(x.cor)};--cor2:${corEscura(x.cor)}${emGrupo ? `;--gcor-item:${esc(corGrupo)}` : ''}">
        <span class="item-cor"></span>
        <div class="item-txt">
          <div class="item-tit">${esc(x.titulo) || 'Sem número'}</div>
          <div class="item-sub">${esc(x.subtitulo) || '&nbsp;'}</div>
          ${at || x.marcadores.length ? `<div class="item-etapa">${at ? esc(at.nome) : ''}${Card.pontasHTML(Card.marcadoresDe(x), 'pontas item-pontas')}</div>` : ''}
        </div>
        <div class="item-mover">
          <button data-mover="-1" title="Subir" ${i === 0 ? 'disabled' : ''}>▲</button>
          <button data-mover="1" title="Descer" ${i === n - 1 ? 'disabled' : ''}>▼</button>
        </div>
      </li>`;
  }

  function renderLista() {
    const ul = $('#lista');
    const lista = dados.postits.map((x) => (p && x.id === p.id ? p : x));
    const grupos = dados.grupos.map((g) => (gr && g.id === gr.id ? gr : g));
    $('#contagem').textContent = lista.length ? `${lista.length}` : '';
    Card.usarMarcadores(dados.marcadores);
    let html = '';
    Card.secoes({ grupos, postits: lista }).forEach((s) => {
      if (s.grupo) {
        const g = s.grupo, gi = grupos.indexOf(g);
        html += `<li class="grupo-cab${selId === `g:${g.id}` ? ' sel' : ''}${g.recolhido ? ' recolhido' : ''}" data-gid="${esc(g.id)}" style="--gcor:${esc(g.cor)}" title="Clique para editar o grupo">
          <button class="grupo-seta" data-recolher title="${g.recolhido ? 'Mostrar os post-its' : 'Esconder os post-its'}">▾</button>
          <span class="grupo-fita"></span>
          <span class="grupo-nome">${esc(g.nome) || 'Sem nome'}</span>
          <span class="grupo-n">${s.postits.length}</span>
          <div class="item-mover">
            <button data-mover-grupo="-1" title="Subir o grupo" ${gi === 0 ? 'disabled' : ''}>▲</button>
            <button data-mover-grupo="1" title="Descer o grupo" ${gi === grupos.length - 1 ? 'disabled' : ''}>▼</button>
          </div>
        </li>`;
        if (!g.recolhido) {
          html += s.postits.length
            ? s.postits.map((x, i) => itemHTML(x, i, s.postits.length, g.cor)).join('')
            : '<li class="grupo-vazio">Nenhum post-it neste grupo</li>';
        }
      } else {
        if (grupos.length) html += '<li class="sem-grupo-cab">Sem grupo</li>';
        html += s.postits.map((x, i) => itemHTML(x, i, s.postits.length, false)).join('');
      }
    });
    ul.innerHTML = html;
  }

  $('#lista').addEventListener('click', (ev) => {
    const cab = ev.target.closest('.grupo-cab');
    if (cab) {
      const gid = cab.dataset.gid;
      const g = dados.grupos.find((x) => x.id === gid);
      if (ev.target.closest('[data-recolher]')) { if (g) api.recolherGrupo(gid, !g.recolhido); return; }
      const mg = ev.target.closest('[data-mover-grupo]');
      if (mg) { flush(); api.moverGrupo(gid, Number(mg.dataset.moverGrupo)); return; }
      selecionar(`g:${gid}`);
      return;
    }
    const li = ev.target.closest('.item');
    if (!li) return;
    const mv = ev.target.closest('[data-mover]');
    if (mv) { flush(); api.moverPostit(li.dataset.id, Number(mv.dataset.mover)); return; }
    selecionar(li.dataset.id);
  });

  function flush() {
    if (pendente) { clearTimeout(timerSalvar); pendente = false; api.salvarPostit(clone(p)); }
    if (pendenteG) { clearTimeout(timerGrupo); pendenteG = false; api.salvarGrupo(clone(gr)); }
  }

  function selecionar(id) {
    flush();
    if (ehGrupo(id)) {
      const g = dados.grupos.find((x) => `g:${x.id}` === id);
      if (g) {
        selId = id; gr = clone(g); p = null;
        renderLista(); renderFormGrupo(); renderPrevia();
        return;
      }
      id = null;
    }
    gr = null;
    selId = id;
    const x = dados.postits.find((q) => q.id === id) || dados.postits[0] || null;
    selId = x ? x.id : null;
    p = x ? clone(x) : null;
    renderLista(); renderForm(); renderPrevia();
  }

  // ------------------------------------------------------------ prévia
  function renderPrevia() {
    const box = $('#previa-card');
    if (gr) {
      $('#previa-tit').textContent = 'Como fica a pasta na borda';
      $('#previa-dica').textContent = 'Na borda, o grupo vira uma pasta parda com o nome na vertical. Passe o mouse nela para abrir o fichário; numa ficha, o post-it inteiro salta ao lado.';
      const chave = JSON.stringify([gr, dados.postits.filter((x) => x.grupo === gr.id)]);
      if (box._chave !== chave) {
        box.innerHTML = `<div class="previa-pasta">${Card.ficharioHTML(gr, dados.postits.filter((x) => x.grupo === gr.id))}</div>`;
        box._chave = chave;
      }
      return;
    }
    box._chave = null;
    $('#previa-tit').textContent = 'Como fica na borda';
    $('#previa-dica').textContent = p && p.grupo
      ? `Este post-it fica guardado na pasta “${nomeGrupo(p.grupo)}”: passe o mouse na pasta e depois na ficha dele. Clique numa bolinha para marcar a etapa atual.`
      : 'Passe o mouse na aba da borda direita para ver o post-it. Clique numa bolinha para marcar a etapa atual.';
    box.innerHTML = p ? Card.cardHTML(p) : '';
    Card.ajustar(box);
    document.fonts.ready.then(() => Card.ajustar(box));
  }

  // ------------------------------------------------------------ formulário
  function renderForm() {
    const f = $('#form');
    if (!p) {
      f.innerHTML = `<div class="vazio-form"><h2>Nenhum post-it por aqui</h2><p>Crie o primeiro para acompanhar um processo.</p><div><button class="btn" id="vazio-novo">+ Novo post-it</button></div></div>`;
      $('#vazio-novo').onclick = novo;
      return;
    }
    const corLivre = !PALETA.some(([c]) => c === p.cor.toLowerCase());
    f.innerHTML = `
      <div class="campo">
        <label class="rotulo" for="f-titulo">Número do processo</label>
        <input id="f-titulo" class="entrada titulo" value="${esc(p.titulo)}" placeholder="00.000/2026" spellcheck="false">
      </div>
      <div class="campo">
        <label class="rotulo" for="f-sub">Instrumento</label>
        <input id="f-sub" class="entrada" value="${esc(p.subtitulo)}" placeholder="Ex.: 1º Termo Aditivo ao Contrato 001/2026">
      </div>
      <div class="campo">
        <label class="rotulo" for="f-data">Última mudança</label>
        <div class="linha"><input id="f-data" type="date" class="entrada data-in" value="${esc(p.data)}"><button class="btn leve" id="f-hoje">Hoje</button></div>
      </div>
      <div class="campo">
        <span class="rotulo">Cor</span>
        <div class="cores">
          ${PALETA.map(([c, n]) => `<button class="cor${c === p.cor.toLowerCase() ? ' sel' : ''}" data-cor="${c}" title="${n}" style="--c:${c};--c2:${corEscura(c)}"></button>`).join('')}
          <label class="cor cor-livre${corLivre ? ' sel' : ''}" title="Cor livre"><input type="color" id="f-cor" value="${esc(p.cor)}"></label>
          <span class="cor-nome">${esc((PALETA.find(([c]) => c === p.cor.toLowerCase()) || [0, 'Cor livre'])[1])}</span>
        </div>
      </div>
      <div class="campo">
        <label class="rotulo" for="f-grupo">Grupo</label>
        <div class="seletor"><select id="f-grupo" class="entrada">
          <option value="">Sem grupo — aba própria na borda</option>
          ${dados.grupos.map((g) => `<option value="${esc(g.id)}"${p.grupo === g.id ? ' selected' : ''}>${esc(g.nome) || 'Sem nome'}</option>`).join('')}
          <option value="__novo">+ Criar um grupo novo…</option>
        </select></div>
      </div>
      <div class="campo">
        <span class="rotulo">Marcadores <span style="text-transform:none;letter-spacing:0">— clique para colar ou tirar</span></span>
        <div class="marc-escolha" id="f-marc">${marcBotoes()}</div>
      </div>
      <div class="campo">
        <span class="rotulo">Etapas <span style="text-transform:none;letter-spacing:0">— clique na bolinha para marcar a atual, arraste para reordenar</span></span>
        <ul id="etapas" class="etapas"></ul>
        <div class="acoes-etapas">
          <button class="btn" id="f-add">+ Adicionar etapa</button>
          <button class="btn leve" id="f-padrao" title="${esc(dados.fluxoPadrao.join(' › '))}">Usar fluxo padrão</button>
          <button class="btn leve" id="f-salvar-padrao" title="Guardar estas etapas como fluxo para novos post-its">Salvar como padrão</button>
        </div>
      </div>
      <div class="campo">
        <label class="rotulo" for="f-tram">Trâmite atual</label>
        <div class="tram-campo">${SETA}<input id="f-tram" class="entrada" value="${esc(p.tramite)}" placeholder="O que está acontecendo agora?"></div>
      </div>
      <div class="rodape-form">
        <div class="linha">
          <button class="btn perigo" id="f-apagar">Apagar post-it</button>
          <button class="btn btn-fixar-ed${p.fixado ? ' ativo' : ''}" id="f-fixar">${Card.ALFINETE}<span>${p.fixado ? 'Devolver à borda' : 'Fixar na tela'}</span></button>
        </div>
        <span class="salvo" id="salvo">✓ Salvo</span>
      </div>`;

    $('#f-titulo').oninput = (e) => { p.titulo = e.target.value; salvar(); };
    $('#f-sub').oninput = (e) => { p.subtitulo = e.target.value; salvar(); };
    $('#f-data').oninput = (e) => { if (e.target.value) { p.data = e.target.value; salvar(); } };
    $('#f-hoje').onclick = () => { p.data = hoje(); $('#f-data').value = p.data; salvar(); };
    $('#f-tram').oninput = (e) => { p.tramite = e.target.value; marcarMudanca(); salvar(); };
    f.querySelectorAll('[data-cor]').forEach((b) => { b.onclick = () => { p.cor = b.dataset.cor; salvar(); renderForm(); }; });
    $('#f-cor').oninput = (e) => { p.cor = e.target.value; salvar(); };
    $('#f-cor').onchange = () => renderForm();
    $('#f-marc').onclick = (ev) => {
      if (ev.target.closest('#f-marc-editar')) { abrirMarcadores(); return; }
      const b = ev.target.closest('[data-m]');
      if (!b) return;
      const id = b.dataset.m;
      p.marcadores = p.marcadores.includes(id) ? p.marcadores.filter((x) => x !== id) : dados.marcadores.map((m) => m.id).filter((x) => x === id || p.marcadores.includes(x));
      b.classList.toggle('on', p.marcadores.includes(id));
      salvar();
    };
    $('#f-grupo').onchange = async (e) => {
      if (e.target.value === '__novo') {
        flush();
        const gid = await api.criarGrupo({ postit: p.id });
        await esperar(() => dados.grupos.some((g) => g.id === gid));
        selecionar(`g:${gid}`);
        const n = $('#g-nome'); if (n) { n.focus(); n.select(); }
        return;
      }
      p.grupo = e.target.value || null; salvar();
    };
    $('#f-add').onclick = () => adicionarEtapa(p.etapas.length);
    $('#f-padrao').onclick = () => confirmar('Usar o fluxo padrão?', `As etapas deste post-it serão trocadas por: ${dados.fluxoPadrao.join(' › ')}.`, 'Trocar', () => {
      p.etapas = dados.fluxoPadrao.map((nome) => ({ id: novoIdEtapa(), nome }));
      p.atual = p.etapas[0]?.id ?? null; marcarMudanca(); salvar(); renderEtapas();
    });
    $('#f-salvar-padrao').onclick = () => {
      const nomes = p.etapas.map((e) => e.nome.trim()).filter(Boolean);
      if (!nomes.length) return;
      confirmar('Salvar como fluxo padrão?', `Novos post-its vão começar com: ${nomes.join(' › ')}.`, 'Salvar', () => api.salvarFluxo(nomes), false);
    };
    $('#f-apagar').onclick = () => confirmar('Apagar este post-it?', `“${p.titulo || 'Sem número'}” será removido da borda. Isso não pode ser desfeito.`, 'Apagar', () => {
      const id = p.id; clearTimeout(timerSalvar); pendente = false; p = null; selId = null; api.apagarPostit(id);
    });
    $('#f-fixar').onclick = () => { flush(); if (p.fixado) api.desafixar(p.id); else api.fixar(p.id, null); };
    renderEtapas();
  }

  function marcBotoes() {
    return dados.marcadores.map((m) => `<button class="m-band${p.marcadores.includes(m.id) ? ' on' : ''}" data-m="${esc(m.id)}" style="--m:${esc(m.cor)}">${esc(m.nome) || 'Sem nome'}</button>`).join('')
      + '<button class="btn leve m-editar" id="f-marc-editar">Editar marcadores…</button>';
  }

  // ------------------------------------------------------------ gerenciar marcadores
  let marcLocal = [], timerMarc = null;
  const novoIdMarc = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  function salvarMarcadores() { clearTimeout(timerMarc); timerMarc = setTimeout(() => api.salvarMarcadores(clone(marcLocal)), 250); }
  function renderMarcadores() {
    const uso = (id) => dados.postits.filter((x) => x.marcadores.includes(id)).length;
    $('#marc-lista').innerHTML = marcLocal.map((m) => `<li data-id="${esc(m.id)}" style="--m:${esc(m.cor)}">
      <label class="marc-cor" title="Cor"><input type="color" value="${esc(m.cor)}"></label>
      <span class="m-band on m-amostra">${esc(m.nome) || 'Sem nome'}</span>
      <input class="entrada marc-nome" value="${esc(m.nome)}" maxlength="30" placeholder="Nome do marcador">
      <span class="marc-uso">${uso(m.id) ? Card.plural(uso(m.id), 'post-it', 'post-its') : ''}</span>
      <button class="mini x marc-apagar" title="Apagar marcador">✕</button>
    </li>`).join('') || '<li class="marc-vazio">Nenhum marcador. Crie o primeiro.</li>';
  }
  function abrirMarcadores() {
    flush();
    marcLocal = clone(dados.marcadores);
    renderMarcadores();
    const m = $('#modal-marc');
    m.hidden = false;
    const fechar = () => { clearTimeout(timerMarc); api.salvarMarcadores(clone(marcLocal)); m.hidden = true; };
    $('#marc-ok').onclick = fechar;
    m.onclick = (e) => { if (e.target === m) fechar(); };
    m.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
    $('#marc-novo').onclick = () => {
      const cores = ['#e03131', '#f08c00', '#1c7ed6', '#7048e8', '#2f9e44', '#0c8599', '#c2255c', '#5c940d'];
      marcLocal.push({ id: novoIdMarc(), nome: '', cor: cores[marcLocal.length % cores.length] });
      renderMarcadores(); salvarMarcadores();
      const ins = $('#marc-lista').querySelectorAll('.marc-nome'); ins[ins.length - 1]?.focus();
    };
  }
  $('#marc-lista').addEventListener('input', (ev) => {
    const li = ev.target.closest('li[data-id]');
    if (!li) return;
    const m = marcLocal.find((x) => x.id === li.dataset.id);
    if (ev.target.classList.contains('marc-nome')) { m.nome = ev.target.value; li.querySelector('.m-amostra').textContent = m.nome || 'Sem nome'; }
    if (ev.target.type === 'color') { m.cor = ev.target.value; li.style.setProperty('--m', m.cor); }
    salvarMarcadores();
  });
  $('#marc-lista').addEventListener('click', (ev) => {
    const b = ev.target.closest('.marc-apagar');
    if (!b) return;
    const li = b.closest('li[data-id]');
    // primeiro clique pede confirmação no próprio botão
    if (!b.classList.contains('confirma')) { b.classList.add('confirma'); b.textContent = 'Apagar?'; setTimeout(() => { if (b.isConnected) { b.classList.remove('confirma'); b.textContent = '✕'; } }, 2500); return; }
    marcLocal = marcLocal.filter((x) => x.id !== li.dataset.id);
    renderMarcadores(); salvarMarcadores();
  });

  function renderFormGrupo() {
    const f = $('#form');
    const corLivre = !CORES_GRUPO.some(([c]) => c === gr.cor.toLowerCase());
    const dentro = dados.postits.filter((x) => x.grupo === gr.id).length;
    f.innerHTML = `
      <div class="campo">
        <label class="rotulo" for="g-nome">Nome do grupo</label>
        <input id="g-nome" class="entrada titulo" value="${esc(gr.nome)}" placeholder="Ex.: Contratos 2026" spellcheck="false">
      </div>
      <div class="campo">
        <span class="rotulo">Cor da fita</span>
        <div class="cores">
          ${CORES_GRUPO.map(([c, n]) => `<button class="cor cor-fita${c === gr.cor.toLowerCase() ? ' sel' : ''}" data-gcor="${c}" title="${n}" style="--c:${c};--c2:${corEscura(c)}"></button>`).join('')}
          <label class="cor cor-livre${corLivre ? ' sel' : ''}" title="Cor livre"><input type="color" id="g-cor" value="${esc(gr.cor)}"></label>
          <span class="cor-nome">${esc((CORES_GRUPO.find(([c]) => c === gr.cor.toLowerCase()) || [0, 'Cor livre'])[1])}</span>
        </div>
      </div>
      <div class="campo">
        <span class="rotulo">Post-its neste grupo <span style="text-transform:none;letter-spacing:0">— marque os que ficam guardados nesta pasta</span></span>
        ${dados.postits.length ? `<ul class="escolha">${dados.postits.map((x) => {
          const aqui = x.grupo === gr.id;
          const outro = x.grupo && !aqui ? nomeGrupo(x.grupo) : '';
          return `<li><label class="escolha-item${aqui ? ' marcado' : ''}" style="--cor:${esc(x.cor)};--cor2:${corEscura(x.cor)}">
            <input type="checkbox" data-pid="${esc(x.id)}"${aqui ? ' checked' : ''}>
            <span class="caixa"></span>
            <span class="item-cor"></span>
            <span class="escolha-txt"><b>${esc(x.titulo) || 'Sem número'}</b><small>${esc(x.subtitulo) || '&nbsp;'}</small></span>
            ${outro ? `<span class="escolha-outro" title="Marcar move o post-it para este grupo">em ${esc(outro)}</span>` : ''}
          </label></li>`;
        }).join('')}</ul>` : '<p class="dica" style="margin:0">Ainda não há post-its.</p>'}
      </div>
      <div class="rodape-form">
        <div class="linha">
          <button class="btn perigo" id="g-apagar">Apagar grupo</button>
          <button class="btn" id="g-novo">+ Novo post-it neste grupo</button>
        </div>
        <span class="salvo" id="salvo">✓ Salvo</span>
      </div>
      <p class="dica-grupo">${dentro ? `${Card.plural(dentro, 'post-it guardado', 'post-its guardados')} nesta pasta.` : 'Pasta vazia: ela só aparece na borda quando tiver algum post-it.'}</p>`;

    $('#g-nome').oninput = (e) => { gr.nome = e.target.value; salvarGrupo(); };
    f.querySelectorAll('[data-gcor]').forEach((b) => { b.onclick = () => { gr.cor = b.dataset.gcor; salvarGrupo(); renderFormGrupo(); }; });
    $('#g-cor').oninput = (e) => { gr.cor = e.target.value; salvarGrupo(); };
    $('#g-cor').onchange = () => renderFormGrupo();
    f.querySelectorAll('[data-pid]').forEach((c) => { c.onchange = () => { flush(); api.definirGrupo(c.dataset.pid, c.checked ? gr.id : null); }; });
    $('#g-apagar').onclick = () => confirmar('Apagar este grupo?',
      `A pasta “${gr.nome || 'Sem nome'}” some da borda. ${dentro === 1 ? 'O post-it dela continua, só fica sem grupo.' : dentro ? `Os ${dentro} post-its dela continuam, só ficam sem grupo.` : ''}`,
      'Apagar', () => { const id = gr.id; clearTimeout(timerGrupo); pendenteG = false; gr = null; selId = null; api.apagarGrupo(id); });
    $('#g-novo').onclick = () => novo(gr.id);
  }

  function renderEtapas() {
    const ul = $('#etapas');
    if (!ul) return;
    const iAtual = p.etapas.findIndex((e) => e.id === p.atual);
    ul.innerHTML = p.etapas.map((e, i) => {
      const est = i < iAtual ? 'feita' : i === iAtual ? 'atual' : 'futura';
      return `<li class="etapa-linha ${est}" data-id="${esc(e.id)}">
        <span class="alca" title="Arrastar para reordenar">⋮⋮</span>
        <button class="marca" title="${est === 'atual' ? 'Etapa atual' : 'Marcar como etapa atual'}"></button>
        <input class="entrada nome" value="${esc(e.nome)}" placeholder="Nome da etapa">
        <span class="tag-atual">${est === 'atual' ? 'atual' : ''}</span>
        <button class="mini" data-acao="subir" title="Subir" ${i === 0 ? 'disabled' : ''}>▲</button>
        <button class="mini" data-acao="descer" title="Descer" ${i === p.etapas.length - 1 ? 'disabled' : ''}>▼</button>
        <button class="mini x" data-acao="remover" title="Remover etapa">✕</button>
      </li>`;
    }).join('');
  }

  function adicionarEtapa(pos) {
    const e = { id: novoIdEtapa(), nome: '' };
    p.etapas.splice(pos, 0, e);
    if (!p.atual) p.atual = e.id;
    salvar(); renderEtapas();
    const inp = $(`.etapa-linha[data-id="${e.id}"] .nome`);
    if (inp) inp.focus();
  }

  function moverEtapa(de, para) {
    if (para < 0 || para >= p.etapas.length || de === para) return;
    const [e] = p.etapas.splice(de, 1);
    p.etapas.splice(para, 0, e);
    salvar(); renderEtapas();
  }

  $('#form').addEventListener('input', (ev) => {
    if (!ev.target.classList.contains('nome')) return;
    const id = ev.target.closest('.etapa-linha').dataset.id;
    const e = p.etapas.find((x) => x.id === id);
    if (e) { e.nome = ev.target.value; salvar(); }
  });
  $('#form').addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && ev.target.classList.contains('nome')) {
      ev.preventDefault();
      const i = p.etapas.findIndex((x) => x.id === ev.target.closest('.etapa-linha').dataset.id);
      adicionarEtapa(i + 1);
    }
  });
  $('#form').addEventListener('click', (ev) => {
    const li = ev.target.closest('.etapa-linha');
    if (!li) return;
    const i = p.etapas.findIndex((x) => x.id === li.dataset.id);
    if (ev.target.closest('.marca')) {
      if (p.atual !== li.dataset.id) { p.atual = li.dataset.id; marcarMudanca(); salvar(); renderEtapas(); }
      return;
    }
    const acao = ev.target.closest('[data-acao]')?.dataset.acao;
    if (acao === 'subir') moverEtapa(i, i - 1);
    if (acao === 'descer') moverEtapa(i, i + 1);
    if (acao === 'remover') {
      const [rem] = p.etapas.splice(i, 1);
      if (p.atual === rem.id) { p.atual = (p.etapas[Math.max(0, i - 1)] || null)?.id ?? null; marcarMudanca(); }
      salvar(); renderEtapas();
    }
  });

  // arrastar etapas (pela alça)
  let arrastando = null;
  $('#form').addEventListener('mousedown', (ev) => {
    const alca = ev.target.closest('.alca');
    if (alca) alca.closest('.etapa-linha').draggable = true;
  });
  $('#form').addEventListener('dragstart', (ev) => {
    const li = ev.target.closest?.('.etapa-linha');
    if (!li) return;
    arrastando = li.dataset.id; li.classList.add('arrastando');
    ev.dataTransfer.effectAllowed = 'move';
    ev.dataTransfer.setData('text/plain', arrastando);
  });
  const limparAlvos = () => document.querySelectorAll('.alvo-cima,.alvo-baixo').forEach((x) => x.classList.remove('alvo-cima', 'alvo-baixo'));
  $('#form').addEventListener('dragover', (ev) => {
    const li = ev.target.closest('.etapa-linha');
    if (!arrastando || !li) return;
    ev.preventDefault();
    limparAlvos();
    const r = li.getBoundingClientRect();
    li.classList.add(ev.clientY < r.top + r.height / 2 ? 'alvo-cima' : 'alvo-baixo');
  });
  $('#form').addEventListener('drop', (ev) => {
    const li = ev.target.closest('.etapa-linha');
    if (!arrastando || !li) return;
    ev.preventDefault();
    const de = p.etapas.findIndex((x) => x.id === arrastando);
    let para = p.etapas.findIndex((x) => x.id === li.dataset.id);
    if (li.classList.contains('alvo-baixo')) para += 1;
    if (de < para) para -= 1;
    limparAlvos();
    moverEtapa(de, para);
  });
  $('#form').addEventListener('dragend', () => {
    arrastando = null; limparAlvos();
    document.querySelectorAll('.etapa-linha').forEach((x) => { x.draggable = false; x.classList.remove('arrastando'); });
  });

  // ------------------------------------------------------------ modal
  function confirmar(titulo, texto, botao, fn, perigo = true) {
    const m = $('#modal');
    $('#modal-tit').textContent = titulo;
    $('#modal-txt').textContent = texto;
    const sim = $('#modal-sim');
    sim.textContent = botao;
    sim.className = `btn${perigo ? ' perigo' : ''}`;
    m.hidden = false;
    sim.focus();
    const fechar = () => { m.hidden = true; sim.onclick = null; };
    sim.onclick = () => { fechar(); fn(); };
    $('#modal-nao').onclick = fechar;
    m.onclick = (e) => { if (e.target === m) fechar(); };
    m.onkeydown = (e) => { if (e.key === 'Escape') fechar(); };
  }

  // ------------------------------------------------------------ ações gerais
  async function novo(grupo) {
    flush();
    const id = await api.novoPostit(typeof grupo === 'string' ? grupo : undefined);
    // os dados chegam pelo evento; seleciona e foca o título
    await esperar(() => dados.postits.some((x) => x.id === id));
    selecionar(id);
    const t = $('#f-titulo'); if (t) { t.focus(); t.select(); }
  }
  async function novoGrupo() {
    flush();
    const gid = await api.criarGrupo({});
    await esperar(() => dados.grupos.some((g) => g.id === gid));
    selecionar(`g:${gid}`);
    const n = $('#g-nome'); if (n) { n.focus(); n.select(); }
  }
  $('#btn-novo').onclick = () => novo();
  $('#btn-novo-grupo').onclick = novoGrupo;
  document.querySelectorAll('[data-j]').forEach((b) => { b.onclick = () => { if (b.dataset.j === 'fechar') flush(); api.janela(b.dataset.j); }; });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key.toLowerCase() === 'n') { e.preventDefault(); novo(); }
    if (e.ctrlKey && e.key.toLowerCase() === 'g') { e.preventDefault(); novoGrupo(); }
    if (e.key === 'Escape' && $('#modal').hidden && $('#modal-marc').hidden) { flush(); api.janela('fechar'); }
  });
  window.addEventListener('beforeunload', flush);

  // ------------------------------------------------------------ dados vindos do processo principal
  function receber(d) {
    const primeira = !dados;
    dados = d;
    if (primeira) { selecionar(selId); return; }
    if (ehGrupo(selId)) {
      const rg = d.grupos.find((g) => `g:${g.id}` === selId);
      if (!rg) { selecionar(null); return; }
      if (!pendenteG) gr = clone(rg);
      if (!digitando()) renderFormGrupo();
      renderPrevia(); renderLista();
      return;
    }
    const remoto = d.postits.find((x) => x.id === selId);
    if (!remoto) { selecionar(null); return; }
    const editando = digitando();
    if (!pendente && JSON.stringify(remoto) !== JSON.stringify(p)) {
      p = clone(remoto);
      if (!editando) renderForm();
      renderPrevia();
    } else if (JSON.stringify(d.marcadores) !== ultimaMarc) renderPrevia(); // nomes/cores dos marcadores mudaram
    const fm = $('#f-marc'); if (fm && p) fm.innerHTML = marcBotoes();
    ultimaMarc = JSON.stringify(d.marcadores);
    renderLista();
  }
  let ultimaMarc = '';
  api.aoReceberDados(receber);
  api.aoSelecionar((id) => selecionar(id));
  api.obterDados().then((d) => { if (!dados) receber(d); });
})();
