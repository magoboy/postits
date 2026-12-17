// Sincronização com o Google Drive (pasta escondida do app). Regras em SINCRONIZACAO.md.
// A parte de juntar é pura (sem Electron) para poder ser testada com o node.
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');

const LISTAS = ['postits', 'grupos', 'marcadores'];
const NOME_ARQUIVO = 'postits-sync.json';
const ESCOPO = 'https://www.googleapis.com/auth/drive.appdata';
const VALIDADE_APAGADOS = 90 * 86400000;

// ---------------------------------------------------------------- texto canônico (chaves em ordem)
function canon(v) {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}
const semMeta = (x) => { const { mod, fixado, ...r } = x; return r; }; // eslint-disable-line no-unused-vars
const clone = (x) => JSON.parse(JSON.stringify(x));
const num = (x) => (Number.isFinite(x) ? x : 0);

// ---------------------------------------------------------------- marcar o que mudou desde a última foto
// foto = null: só tira a foto (e dá `mod = padrao` a quem não tem). Devolve { foto, mudou }.
function carimbar(d, foto, { agora = Date.now(), padrao = agora } = {}) {
  d.apagados = d.apagados && typeof d.apagados === 'object' ? d.apagados : {};
  d.ordemMod = d.ordemMod && typeof d.ordemMod === 'object' ? d.ordemMod : {};
  let mudou = false;
  const nova = { listas: {}, fluxo: canon(d.fluxoPadrao) };
  for (const l of LISTAS) {
    const antes = foto?.listas[l];
    const itens = new Map();
    for (const it of d[l] || []) {
      const t = canon(semMeta(it));
      itens.set(it.id, t);
      if (antes && antes.itens.get(it.id) !== t) { it.mod = agora; mudou = true; }
      else if (!Number.isFinite(it.mod)) it.mod = padrao;
    }
    const ordem = [...itens.keys()];
    if (antes) {
      for (const id of antes.ordem) if (!itens.has(id)) { d.apagados[id] = agora; mudou = true; }
      const comuns = new Set(antes.ordem.filter((id) => itens.has(id)));
      const a = antes.ordem.filter((id) => comuns.has(id)), b = ordem.filter((id) => comuns.has(id));
      if (a.join('\n') !== b.join('\n')) { d.ordemMod[l] = agora; mudou = true; }
    }
    if (!Number.isFinite(d.ordemMod[l])) d.ordemMod[l] = 0;
    nova.listas[l] = { itens, ordem };
  }
  if (foto && foto.fluxo !== nova.fluxo) { d.fluxoMod = agora; mudou = true; }
  else if (!Number.isFinite(d.fluxoMod)) d.fluxoMod = padrao;
  for (const [id, t] of Object.entries(d.apagados)) if (!Number.isFinite(t) || agora - t > VALIDADE_APAGADOS) delete d.apagados[id];
  return { foto: nova, mudou };
}

// ---------------------------------------------------------------- juntar local + Drive
function adotarIds(L, R) {
  const idsR = new Set((R.postits || []).map((p) => p.id));
  const idsL = new Set(L.postits.map((p) => p.id));
  const livres = new Map();
  for (const p of R.postits || []) {
    const t = String(p.titulo ?? '').trim();
    if (t && !idsL.has(p.id) && !livres.has(t)) livres.set(t, p.id);
  }
  for (const p of L.postits) {
    if (idsR.has(p.id)) continue;
    const t = String(p.titulo ?? '').trim();
    if (livres.has(t)) { p.id = livres.get(t); livres.delete(t); }
  }
}

function juntar(local, remoto, { primeira = false } = {}) {
  const L = clone(local);
  if (!remoto) return L;
  const R = clone(remoto);
  if (primeira) adotarIds(L, R);
  const apag = {};
  for (const src of [R.apagados, L.apagados]) for (const [id, t] of Object.entries(src || {})) if (Number.isFinite(t)) apag[id] = Math.max(apag[id] ?? 0, t);
  const out = { ...L, ordemMod: { ...(L.ordemMod || {}) } };
  for (const l of LISTAS) {
    const lista = (x) => (Array.isArray(x[l]) ? x[l] : []);
    const lm = new Map(lista(L).map((i) => [i.id, i])), rm = new Map(lista(R).map((i) => [i.id, i]));
    const escolhido = new Map();
    for (const id of new Set([...lm.keys(), ...rm.keys()])) {
      const a = lm.get(id), b = rm.get(id);
      let v;
      if (!a || !b) v = a || b;
      else if (num(a.mod) !== num(b.mod)) v = num(a.mod) > num(b.mod) ? a : b;
      else v = canon(semMeta(a)) >= canon(semMeta(b)) ? a : b;
      if (apag[id] !== undefined) {
        if (apag[id] >= num(v.mod)) continue;
        delete apag[id];
      }
      v = { ...v };
      if (l === 'postits') v.fixado = a ? (a.fixado ?? null) : null;
      escolhido.set(id, v);
    }
    const oL = num(L.ordemMod?.[l]), oR = num(R.ordemMod?.[l]);
    const [base, outra] = oL > oR ? [lista(L), lista(R)] : [lista(R), lista(L)];
    const vistos = new Set();
    out[l] = [];
    for (const i of [...base, ...outra]) if (escolhido.has(i.id) && !vistos.has(i.id)) { vistos.add(i.id); out[l].push(escolhido.get(i.id)); }
    out.ordemMod[l] = Math.max(oL, oR);
  }
  const fL = num(L.fluxoMod), fR = num(R.fluxoMod);
  if (Array.isArray(R.fluxoPadrao) && R.fluxoPadrao.length
    && (fR > fL || (fR === fL && canon(R.fluxoPadrao) > canon(L.fluxoPadrao)))) out.fluxoPadrao = R.fluxoPadrao;
  out.fluxoMod = Math.max(fL, fR);
  out.apagados = apag;
  // arrumação (não mexe em mod)
  const grupos = new Set(out.grupos.map((g) => g.id)), marc = new Set(out.marcadores.map((m) => m.id));
  for (const p of out.postits) {
    if (p.grupo && !grupos.has(p.grupo)) p.grupo = null;
    if (Array.isArray(p.marcadores)) p.marcadores = p.marcadores.filter((id) => marc.has(id));
  }
  return out;
}

// o que vai para o Drive: sem `config` e sem `fixado` (são de cada aparelho)
function paraDrive(d) {
  const { config, ...r } = clone(d); // eslint-disable-line no-unused-vars
  r.postits = r.postits.map((p) => { const { fixado, ...q } = p; return q; }); // eslint-disable-line no-unused-vars
  return r;
}

// ---------------------------------------------------------------- destino: pasta local (testes)
class PastaLocal {
  constructor(dir) { this.arq = path.join(dir, NOME_ARQUIVO); fs.mkdirSync(dir, { recursive: true }); }
  get nome() { return 'pasta de teste'; }
  async versao() { try { return String(fs.statSync(this.arq).mtimeMs); } catch (_) { return null; } }
  async baixar() { return { conteudo: JSON.parse(fs.readFileSync(this.arq, 'utf8')), versao: await this.versao() }; }
  async enviar(c) {
    const tmp = `${this.arq}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(c, null, 2)); fs.renameSync(tmp, this.arq);
    return this.versao();
  }
}

// ---------------------------------------------------------------- destino: Google Drive
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function lerCredencial(arquivo) {
  const j = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  const c = j.installed || j.web || j;
  if (!c.client_id || !c.client_secret) throw new Error('arquivo sem client_id/client_secret');
  return { client_id: c.client_id, client_secret: c.client_secret };
}

const PAGINA_OK = `<!DOCTYPE html><meta charset="utf-8"><title>Post-its</title>
<body style="margin:0;height:100vh;display:grid;place-items:center;background:#3a4858;font:20px system-ui">
<div style="background:linear-gradient(#ffe873,#ffdf4d);color:#2b2414;padding:36px 44px;box-shadow:0 18px 40px -12px #0008;transform:rotate(-1.5deg)">
<b style="font-size:26px">Pronto!</b><br>O Post-its está ligado ao Google Drive.<br>Pode fechar esta aba.</div>`;
const PAGINA_ERRO = (m) => `<!DOCTYPE html><meta charset="utf-8"><title>Post-its</title><body style="font:18px system-ui;padding:40px">Não deu certo: ${String(m).replace(/</g, '&lt;')}. Tente de novo pelo menu do Post-its.`;

// Login pelo navegador (loopback + PKCE). abrir(url) abre o navegador. Devolve os tokens.
function entrarGoogle(cred, abrir, { tempo = 5 * 60000 } = {}) {
  return new Promise((ok, falha) => {
    const verificador = b64url(crypto.randomBytes(48));
    const desafio = b64url(crypto.createHash('sha256').update(verificador).digest());
    const estado = b64url(crypto.randomBytes(16));
    let redirect = '';
    const fim = (err, val) => { clearTimeout(t); srv.close(); err ? falha(err) : ok(val); };
    const srv = http.createServer(async (req, res) => {
      const u = new URL(req.url, redirect);
      if (u.pathname !== '/') { res.writeHead(404); res.end(); return; }
      const code = u.searchParams.get('code');
      if (u.searchParams.get('state') !== estado || (!code && !u.searchParams.get('error'))) { res.writeHead(400); res.end(); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      if (!code) { res.end(PAGINA_ERRO(u.searchParams.get('error'))); fim(new Error(u.searchParams.get('error'))); return; }
      try {
        const r = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ code, client_id: cred.client_id, client_secret: cred.client_secret, code_verifier: verificador, grant_type: 'authorization_code', redirect_uri: redirect }),
        });
        const j = await r.json();
        if (!r.ok || !j.refresh_token) throw new Error(j.error_description || j.error || 'o Google não devolveu a autorização');
        let email = null;
        try { email = JSON.parse(Buffer.from(j.id_token.split('.')[1], 'base64url').toString()).email || null; } catch (_) {}
        res.end(PAGINA_OK);
        fim(null, { refresh_token: j.refresh_token, access_token: j.access_token, expira: Date.now() + (j.expires_in - 60) * 1000, email });
      } catch (e) { res.end(PAGINA_ERRO(e.message)); fim(e); }
    });
    const t = setTimeout(() => fim(new Error('tempo esgotado esperando o login')), tempo);
    srv.listen(0, '127.0.0.1', () => {
      redirect = `http://127.0.0.1:${srv.address().port}`;
      const q = new URLSearchParams({
        client_id: cred.client_id, redirect_uri: redirect, response_type: 'code', scope: `openid email ${ESCOPO}`,
        code_challenge: desafio, code_challenge_method: 'S256', state: estado, access_type: 'offline', prompt: 'consent',
      });
      abrir(`https://accounts.google.com/o/oauth2/v2/auth?${q}`);
    });
  });
}

async function sairGoogle(token) {
  try { await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: 'POST' }); } catch (_) {}
}

class GoogleDrive {
  // tokens: { refresh_token, access_token, expira }; aoRenovar(tokens) guarda os tokens novos
  constructor(cred, tokens, aoRenovar) { this.cred = cred; this.tok = tokens; this.aoRenovar = aoRenovar; this.id = null; }
  get nome() { return 'Google Drive'; }
  async token() {
    if (this.tok.access_token && Date.now() < this.tok.expira) return this.tok.access_token;
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: this.cred.client_id, client_secret: this.cred.client_secret, refresh_token: this.tok.refresh_token, grant_type: 'refresh_token' }),
    });
    const j = await r.json();
    if (!r.ok) {
      const e = new Error(j.error === 'invalid_grant' ? 'a autorização do Google expirou; entre de novo' : (j.error_description || j.error || `erro ${r.status}`));
      e.reautorizar = j.error === 'invalid_grant';
      throw e;
    }
    this.tok = { ...this.tok, access_token: j.access_token, expira: Date.now() + (j.expires_in - 60) * 1000 };
    this.aoRenovar?.(this.tok);
    return this.tok.access_token;
  }
  async api(url, opt = {}) {
    const r = await fetch(url, { ...opt, headers: { ...(opt.headers || {}), Authorization: `Bearer ${await this.token()}` } });
    if (r.status === 401) { this.tok.expira = 0; }
    if (!r.ok) { const t = await r.text(); throw new Error(`Drive ${r.status}: ${t.slice(0, 200)}`); }
    return r;
  }
  async achar() {
    if (this.id) return this.id;
    const q = encodeURIComponent(`name='${NOME_ARQUIVO}'`);
    const j = await (await this.api(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,version)&pageSize=10`)).json();
    const fs_ = (j.files || []).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (!fs_.length) return null;
    this.id = fs_[0].id;
    if (fs_.length > 1) { // dois aparelhos criaram ao mesmo tempo: junta tudo no primeiro e apaga os outros
      let c = (await this.baixar()).conteudo;
      for (const f of fs_.slice(1)) {
        const o = await (await this.api(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`)).json();
        c = juntar(c, o);
        await this.api(`https://www.googleapis.com/drive/v3/files/${f.id}`, { method: 'DELETE' });
      }
      await this.enviar(c);
    }
    return this.id;
  }
  async versao() {
    const id = await this.achar();
    if (!id) return null;
    try {
      return String((await (await this.api(`https://www.googleapis.com/drive/v3/files/${id}?fields=id,version`)).json()).version);
    } catch (e) { if (/Drive 404/.test(e.message)) { this.id = null; return null; } throw e; }
  }
  async baixar() {
    const id = await this.achar();
    const conteudo = await (await this.api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`)).json();
    return { conteudo, versao: await this.versao() };
  }
  async enviar(c) {
    const corpo = JSON.stringify(c);
    const id = await this.achar();
    let j;
    if (id) {
      j = await (await this.api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media&fields=id,version`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: corpo,
      })).json();
    } else {
      const sep = `postits${crypto.randomBytes(8).toString('hex')}`;
      const multi = `--${sep}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: NOME_ARQUIVO, parents: ['appDataFolder'] })}\r\n`
        + `--${sep}\r\nContent-Type: application/json\r\n\r\n${corpo}\r\n--${sep}--`;
      j = await (await this.api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,version', {
        method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${sep}` }, body: multi,
      })).json();
      this.id = j.id;
    }
    return String(j.version);
  }
}

module.exports = { canon, carimbar, juntar, paraDrive, PastaLocal, GoogleDrive, entrarGoogle, sairGoogle, lerCredencial, NOME_ARQUIVO };
