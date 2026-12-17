// Só para testes (modo DEV): duas instâncias mexem nos dados e sincronizam por uma pasta.
const crypto = require('crypto');
const { canon, paraDrive } = require('../sync');
module.exports = (nome, api) => {
  const espera = (s) => new Promise((r) => setTimeout(r, s * 1000));
  const log = (...a) => console.log(`[${nome}]`, ...a);
  const resumo = () => {
    const d = api.data;
    return d.postits.map((p) => `${p.titulo}|${p.cor}|${p.tramite.slice(0, 18)}`).join('  ;  ');
  };
  (async () => {
    await espera(5);
    log('início:', api.data.postits.length, 'post-its');
    if (nome === 'A') {
      api.data.postits[0].tramite = 'editado no A'; api.mudou();
      await espera(2);
      api.data.postits.splice(4, 1); api.mudou();
      await espera(7); await api.sincronizar();
      await espera(4); await api.sincronizar();
      await espera(3);
    } else {
      await espera(2);
      const d = api.data;
      d.postits.find((p) => p.titulo === '3.210/2026').cor = '#ffb3c7';
      d.postits.push({ ...JSON.parse(JSON.stringify(d.postits[0])), id: 'pnovoB', titulo: '9.999/2026', tramite: 'criado no B', mod: undefined });
      const i = d.postits.findIndex((p) => p.titulo === '3.457/2026');
      d.postits.push(d.postits.splice(i, 1)[0]); // move para o fim
      api.mudou();
      await espera(3); await api.sincronizar();
      await espera(6);
    }
    const h = crypto.createHash('sha1').update(canon(paraDrive(api.data))).digest('hex').slice(0, 10);
    log('fim:', h, '\n   ', resumo());
    log('ids únicos de título?', new Set(api.data.postits.map((p) => p.titulo)).size === api.data.postits.length);
    api.sair();
  })();
};
