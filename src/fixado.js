// Post-it fixado na tela: uma janela própria, arrastável, sempre por cima.
(() => {
  const api = window.postits;
  const q = new URLSearchParams(location.search);
  const id = q.get('id');
  const el = document.getElementById('nota');
  let atual = null, marcouAgora = false;

  document.body.classList.add(q.get('animar') ? 'entrando' : 'restaurando');
  setTimeout(() => document.body.classList.remove('entrando', 'restaurando'), 800);

  function render(p) {
    el.innerHTML = Card.cardHTML(p, { interativo: true, fixado: true });
    Card.ajustar(el);
    if (marcouAgora) { el.classList.add('mudou'); setTimeout(() => el.classList.remove('mudou'), 600); marcouAgora = false; }
    requestAnimationFrame(() => {
      const nota = el.querySelector('.nota'), b = el.querySelector('.bands');
      // posições sem as transformações de animação (offset*), relativas à janela
      const bands = b ? { direita: 28 + b.offsetLeft + b.offsetWidth, topo: 28 + b.offsetTop, altura: b.offsetHeight } : null;
      api.tamanhoFixado({ h: nota.offsetHeight, bands });
    });
  }

  el.addEventListener('click', (ev) => {
    if (!atual) return;
    if (ev.target.closest('.btn-editar')) return api.abrirEditor(id);
    if (ev.target.closest('.btn-fixar')) return api.desafixar(id);
    const et = ev.target.closest('[data-etapa]');
    if (et && !et.classList.contains('atual')) { marcouAgora = true; api.marcarAtual(id, et.dataset.etapa); }
  });

  api.aoReceberDados((d) => {
    const p = d.postits.find((x) => x.id === id);
    if (!p) return;
    Card.usarMarcadores(d.marcadores);
    const chave = JSON.stringify([{ ...p, fixado: null }, Card.marcadoresDe(p)]);
    if (chave === atual) return;
    atual = chave;
    document.fonts.ready.then(() => render(p));
  });
  api.aoSair(() => document.body.classList.add('saindo'));
  api.aoChamar(() => {
    document.body.classList.remove('chamando'); void document.body.offsetWidth;
    document.body.classList.add('chamando');
    setTimeout(() => document.body.classList.remove('chamando'), 800);
  });
})();
