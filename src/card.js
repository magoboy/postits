// Desenho do post-it, compartilhado entre a borda e a pré-visualização do editor.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function hexParaHsl(hex) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    let h = 0, s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
    }
    return [h, s * 100, l * 100];
  }

  // Cor de baixo do degradê: o mesmo tom, um pouco mais escuro e saturado.
  function corEscura(hex) {
    if (hex.toLowerCase() === '#ffe873') return '#ffdf4d';
    const [h, s, l] = hexParaHsl(hex);
    return `hsl(${h.toFixed(1)} ${Math.min(100, s + 4).toFixed(1)}% ${Math.max(0, l - 7.5).toFixed(1)}%)`;
  }

  const fmtData = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? `${m[3]}/${m[2]}` : '';
  };
  const fmtDataLonga = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
  };

  const SETA = '<svg class="seta" viewBox="0 0 24 14" aria-hidden="true"><path d="M1.5 7.4c5.2-.5 11.6-.2 18.6-.3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M14.6 2.2c2.2 1.6 4.4 3.3 6.6 4.9-2.3 1.5-4.5 3-6.8 4.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const LAPIS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.2L15.6 5.2a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19 4 20z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M13.8 7l3.2 3.2" stroke="currentColor" stroke-width="1.9"/></svg>';

  function linhaDoTempo(p, interativo) {
    const iAtual = Math.max(0, p.etapas.findIndex((e) => e.id === p.atual));
    const n = p.etapas.length;
    if (!n) return '<div class="tl-vazia">Sem etapas</div>';
    return `<ol class="tl" style="--n:${n}">${p.etapas.map((e, i) => {
      const est = i < iAtual ? 'feita' : i === iAtual ? 'atual' : 'futura';
      const attrs = interativo ? ` data-etapa="${esc(e.id)}" title="${est === 'atual' ? 'Etapa atual' : 'Marcar como etapa atual'}"` : '';
      return `<li class="et ${est}" style="--i:${i}"${attrs}><span class="ponto"></span><span class="rot">${esc(e.nome) || '&nbsp;'}</span></li>`;
    }).join('')}</ol>`;
  }

  const ALFINETE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 3.6h5.6l-.9 5.1 3.3 3.4v1.6H6.8v-1.6l3.3-3.4-.9-5.1z" fill="var(--alf, none)" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 13.7v6.7" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>';

  // ------------------------------------------------------------ marcadores (bandeirinhas adesivas)
  let MARC = [];
  const usarMarcadores = (lista) => { MARC = Array.isArray(lista) ? lista : []; };
  const marcadoresDe = (p) => (p.marcadores || []).map((id) => MARC.find((m) => m.id === id)).filter(Boolean);
  // bandeirinhas com o nome, saindo da beirada do papel
  function bandeirasHTML(p) {
    const ms = marcadoresDe(p);
    if (!ms.length) return '';
    return `<div class="bands">${ms.map((m) => `<span class="band" style="--m:${esc(m.cor)}">${esc(m.nome)}</span>`).join('')}</div>`;
  }
  // pontinhas de bandeira (sem texto) para abas, pastas, fichas e listas
  function pontasHTML(ms, cls = 'pontas') {
    if (!ms.length) return '';
    return `<span class="${cls}" title="${esc(ms.map((m) => m.nome).join(', '))}">${ms.map((m) => `<i style="--m:${esc(m.cor)}"></i>`).join('')}</span>`;
  }
  // marcadores de vários post-its, sem repetir, na ordem da lista de marcadores
  const marcadoresUniao = (ps) => { const ids = new Set(ps.flatMap((p) => p.marcadores || [])); return MARC.filter((m) => ids.has(m.id)); };

  function cardHTML(p, { interativo = false, fixado = false } = {}) {
    return `
      <div class="nota" style="--cor:${esc(p.cor)};--cor2:${corEscura(p.cor)}">
      <div class="sombra-curva"></div>
      <div class="papel">
        <div class="fita"></div>
        <header class="cab">
          <div class="cab-txt">
            <h1 class="tit">${esc(p.titulo) || '<span class="vazio">Sem número</span>'}</h1>
            <p class="sub">${esc(p.subtitulo) || '&nbsp;'}</p>
          </div>
          <div class="cab-lado">
            <time class="data" title="Última mudança: ${fmtDataLonga(p.data)}">${fmtData(p.data)}</time>
            ${interativo ? `<div class="acoes">
              <button class="btn-acao btn-fixar${fixado ? ' ativo' : ''}" title="${fixado ? 'Devolver à borda' : 'Fixar na tela'}">${ALFINETE}</button>
              <button class="btn-acao btn-editar" title="Editar post-it">${LAPIS}</button>
            </div>` : ''}
          </div>
        </header>
        <div class="tracejado"></div>
        ${linhaDoTempo(p, interativo)}
        <div class="tracejado"></div>
        <p class="tram">${SETA}<span>${esc(p.tramite) || '<span class="vazio">Sem trâmite</span>'}</span></p>
      </div>${bandeirasHTML(p)}</div>`;
  }

  // Ajusta os rótulos da linha do tempo depois de desenhados, para que nunca se sobreponham.
  // Tenta, nesta ordem: todos embaixo; letra menor; alternando acima/abaixo (cada rótulo ganha
  // o dobro de largura); letra menor; e, só se nada servir, quebra a palavra.
  const TENTATIVAS = [
    { alterna: false, fs: 13.5, linhas: 2 },
    { alterna: false, fs: 12.5, linhas: 2 },
    { alterna: true, fs: 13.5, linhas: 3 },
    { alterna: true, fs: 12.5, linhas: 3 },
    { alterna: true, fs: 11.5, linhas: 3 },
    { alterna: true, fs: 11, linhas: 4 },
  ];
  const FOLGA_BORDA = 6, ESPACO = 7, BASE_TOPO = 14;

  function ajustarTl(tl) {
    const ets = [...tl.children].filter((e) => e.classList.contains('et'));
    if (!ets.length || !tl.offsetWidth) return;
    const rots = ets.map((e) => e.querySelector('.rot'));
    const centros = ets.map((e) => e.offsetLeft + e.offsetWidth / 2);
    const W = tl.offsetWidth;

    const intervalos = (alterna) => ets.map((_, i) => {
      // faixa livre do rótulo: até o meio do caminho para o vizinho do mesmo lado, ou até a beira do papel
      const passo = alterna ? 2 : 1, c = centros[i];
      const ant = centros[i - passo], prox = centros[i + passo];
      const L = ant === undefined ? -FOLGA_BORDA : c - (c - ant - ESPACO) / 2;
      const R = prox === undefined ? W + FOLGA_BORDA : c + (prox - c - ESPACO) / 2;
      return [L, R];
    });

    const aplicar = ({ alterna, fs }, quebra) => {
      tl.classList.toggle('tl-alterna', alterna);
      tl.classList.toggle('tl-quebra', !!quebra);
      tl.style.setProperty('--rot-fs', `${fs}px`);
      const iv = intervalos(alterna);
      ets.forEach((e, i) => {
        e.classList.toggle('cima', alterna && i % 2 === 1);
        const [L, R] = iv[i];
        rots[i].style.width = `${Math.max(20, Math.floor(R - L))}px`;
        rots[i].style.setProperty('--dx', `${((L + R) / 2 - centros[i]).toFixed(1)}px`);
      });
      espacoAcima(alterna);
    };

    const espacoAcima = (alterna) => {
      tl.style.marginTop = '';
      if (alterna) {
        const alt = Math.max(0, ...rots.filter((_, i) => i % 2 === 1).map((r) => r.offsetHeight));
        tl.style.marginTop = `${BASE_TOPO + alt + 5}px`;
      }
    };

    // depois de achar uma tentativa que serve: encolhe cada rótulo para a largura do próprio texto
    // e o centraliza sob a bolinha, deslizando para dentro só o necessário (pontas da linha)
    const finalizar = (alterna) => {
      const iv = intervalos(alterna);
      rots.forEach((r, i) => {
        const rg = document.createRange(); rg.selectNodeContents(r);
        const tw = Math.ceil(Math.max(...[...rg.getClientRects()].map((q) => q.width), 0)) + 2;
        const [L, R] = iv[i];
        const esq = Math.min(Math.max(centros[i] - tw / 2, L), Math.max(L, R - tw));
        r.style.width = `${tw}px`;
        r.style.setProperty('--dx', `${(esq + tw / 2 - centros[i]).toFixed(1)}px`);
      });
      espacoAcima(alterna);
    };

    const cabe = ({ linhas }) => rots.every((r) => {
      const lh = parseFloat(getComputedStyle(r).fontSize) * 1.05;
      return r.scrollWidth <= r.clientWidth + 0.5 && r.offsetHeight <= lh * linhas + 2;
    });

    for (const t of TENTATIVAS) { aplicar(t); if (cabe(t)) { finalizar(t.alterna); return; } }
    aplicar(TENTATIVAS[TENTATIVAS.length - 1], true);
  }

  function ajustar(raiz) { (raiz || document).querySelectorAll('.tl').forEach(ajustarTl); }

  // Ordem de exibição: cada grupo (na ordem dos grupos) com seus post-its, depois os sem grupo.
  function secoes(d) {
    const out = (d.grupos || []).map((g) => ({ grupo: g, postits: d.postits.filter((p) => p.grupo === g.id) }));
    const soltos = d.postits.filter((p) => !p.grupo || !(d.grupos || []).some((g) => g.id === p.grupo));
    if (soltos.length) out.push({ grupo: null, postits: soltos });
    return out;
  }

  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  // Linha do tempo em miniatura (bolinhas) para as fichas da pasta.
  function miniTL(p) {
    const ia = Math.max(0, p.etapas.findIndex((e) => e.id === p.atual));
    if (!p.etapas.length) return '';
    return `<div class="mini-tl">${p.etapas.map((e, k) => `${k ? `<b class="${k > ia ? 'f' : ''}"></b>` : ''}<i class="${k === ia ? 'a' : k > ia ? 'f' : ''}"></i>`).join('')}<span>${esc(p.etapas[ia].nome)}</span></div>`;
  }

  // Ficha compacta de um post-it dentro da pasta do grupo.
  function fichaHTML(p, k = 0) {
    return `<div class="ficha${p.fixado ? ' fixada' : ''}" data-id="${esc(p.id)}" style="--cor:${esc(p.cor)};--cor2:${corEscura(p.cor)};--k:${k}"
        title="${p.fixado ? 'Fixado na tela — clique para encontrá-lo' : 'Clique duas vezes para editar'}">
      <div class="ficha-cab"><span class="ficha-tit">${esc(p.titulo) || 'Sem número'}</span>${p.fixado ? `<span class="ficha-alf">${ALFINETE}</span>` : ''}<span class="ficha-data">${fmtData(p.data)}</span></div>
      <div class="ficha-sub">${esc(p.subtitulo) || '&nbsp;'}</div>
      ${miniTL(p)}
      ${p.tramite ? `<div class="ficha-tram">${SETA}<span>${esc(p.tramite)}</span></div>` : ''}
      ${pontasHTML(marcadoresDe(p), 'pontas ficha-pontas')}
    </div>`;
  }

  // Pasta aberta (fichário): orelha com o nome e as fichas dos post-its.
  function ficharioHTML(g, postits, { interativo = false } = {}) {
    const fix = postits.filter((p) => p.fixado).length;
    return `
      <div class="orelha" style="--gcor:${esc(g.cor)}"><span class="orelha-nome">${esc(g.nome) || 'Sem nome'}</span>${interativo ? `<button class="btn-acao btn-grupo" title="Editar grupo">${LAPIS}</button>` : ''}</div>
      <div class="pasta-corpo" style="--gcor:${esc(g.cor)}">
        <div class="pasta-meta">${plural(postits.length, 'post-it', 'post-its')}${fix ? ` · ${fix} na tela` : ''}</div>
        <div class="fichas">${postits.length ? postits.map(fichaHTML).join('') : '<div class="fichas-vazio">Nenhum post-it nesta pasta ainda.</div>'}</div>
        ${interativo ? '<button class="nova-ficha">+ Novo post-it nesta pasta</button>' : ''}
      </div>`;
  }

  window.Card = { usarMarcadores, marcadoresDe, marcadoresUniao, pontasHTML, cardHTML, fichaHTML, ficharioHTML, secoes, plural, LAPIS, ajustar, corEscura, fmtData, fmtDataLonga, esc, SETA, ALFINETE };
})();
