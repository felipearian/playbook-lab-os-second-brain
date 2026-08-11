/* mission.js - estado do Mission Control (Big Numbers, brief e store de to-dos).

   Regra de arquitetura: este modulo NUNCA fala com API externa e nunca guarda
   segredo. Quem tem credencial sao as rotinas do Victor-OS, que reescrevem
   state/mission.json. Aqui a gente le arquivo e, no caso dos to-dos, escreve
   com seguranca.

   Confiabilidade do store (as regras que o plano fixou):
     - dedupe_key obrigatoria em tudo que e ingerido
     - merge por dedupe_key (e por titulo normalizado) preservando status:
       tarefa concluida nunca ressuscita
     - escrita atomica: grava .tmp e renomeia
     - ingestao nunca apaga tarefa do usuario
*/
'use strict';
const fs = require('fs');
const path = require('path');

const STATE_DIR = path.join(__dirname, 'state');
const MISSION_FILE = path.join(STATE_DIR, 'mission.json');
const TODOS_FILE = path.join(STATE_DIR, 'todos.json');

const STATUSES = new Set(['open', 'doing', 'done', 'snoozed']);
const SOURCES = new Set(['manual', 'diario', 'memory', 'call']);

// ---------- basicos ----------
function nowISO() {
  // ISO com offset local, pra bater com o resto do OS (America/Sao_Paulo)
  const d = new Date();
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const pad = n => String(Math.floor(Math.abs(n))).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
    + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds())
    + sign + pad(off / 60) + ':' + pad(off % 60);
}
function today() { return nowISO().slice(0, 10); }

function ensureDir() { fs.mkdirSync(STATE_DIR, { recursive: true }); }

function atomicWriteJSON(file, data) {
  ensureDir();
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file); // rename e atomico no mesmo filesystem
}

function mtimeOf(file) {
  try { return fs.statSync(file).mtimeMs; } catch { return 0; }
}

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return fallback; }
}

function slug(s) {
  return String(s).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}
// chave de titulo: usada pra nao criar duas tarefas pra mesma coisa vinda de
// dias/fontes diferentes, e pra nao ressuscitar o que ja foi concluido
function titleKey(s) { return slug(s).slice(0, 48); }

function newId() {
  return 't_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
}

// ---------- mission.json (numeros + brief) ----------
// Se a rotina de refresh nao rodou ou falhou, devolvemos o ultimo valor conhecido
// MARCADO como velho. Melhor um numero honestamente velho que um numero falso.
const STALE_AFTER_H = 26;

function readMission() {
  const raw = readJSON(MISSION_FILE, null);
  if (!raw) {
    return {
      generated_at: null,
      missing: true,
      big_numbers: [],
      brief: { agenda: [], followups: [], emails: [], onde_parei: [] },
    };
  }
  const nums = (raw.big_numbers || []).map(n => {
    const upd = n.updated_at || raw.generated_at;
    let stale = !!n.stale;
    if (!stale && upd) {
      const ageH = (Date.now() - new Date(upd).getTime()) / 3.6e6;
      if (ageH > STALE_AFTER_H) stale = true;
    }
    if (!upd) stale = true;
    return { ...n, stale };
  });
  return {
    generated_at: raw.generated_at || null,
    missing: false,
    big_numbers: nums,
    brief: {
      agenda: (raw.brief && raw.brief.agenda) || [],
      followups: (raw.brief && raw.brief.followups) || [],
      emails: (raw.brief && raw.brief.emails) || [],
      onde_parei: (raw.brief && raw.brief.onde_parei) || [],
    },
  };
}

// ---------- store de to-dos ----------
function emptyStore() { return { version: 1, items: [] }; }

function readStore() {
  const s = readJSON(TODOS_FILE, null);
  if (!s || !Array.isArray(s.items)) return emptyStore();
  return { version: s.version || 1, items: s.items };
}

/* mutate: read -> aplica -> write, com protecao contra escrita concorrente.
   Uma rotina externa pode estar escrevendo o arquivo no mesmo instante. Se o
   mtime mudou entre a leitura e a escrita, refazemos em cima do estado novo em
   vez de sobrescrever o trabalho do outro. */
function mutate(applyFn, attempts = 4) {
  let lastErr = null;
  for (let i = 0; i < attempts; i++) {
    const before = mtimeOf(TODOS_FILE);
    const store = readStore();
    let out;
    try { out = applyFn(store); }
    catch (e) { lastErr = e; break; }
    if (mtimeOf(TODOS_FILE) !== before) continue; // alguem escreveu no meio, refaz
    atomicWriteJSON(TODOS_FILE, store);
    return out;
  }
  throw lastErr || new Error('todos.json esta ocupado, tente de novo em um instante');
}

function normalizeItem(raw) {
  const t = String(raw.title || '').trim();
  if (!t) throw new Error('titulo obrigatorio');
  const status = STATUSES.has(raw.status) ? raw.status : 'open';
  const source = SOURCES.has(raw.source) ? raw.source : 'manual';
  const ts = nowISO();
  return {
    id: raw.id || newId(),
    dedupe_key: raw.dedupe_key || (source + ':' + slug(t) + ':' + Date.now().toString(36)),
    title: t.slice(0, 300),
    status,
    source,
    origin: {
      label: (raw.origin && raw.origin.label) || (source === 'manual' ? 'Adicionada por voce' : ''),
      date: (raw.origin && raw.origin.date) || today(),
      ref: (raw.origin && raw.origin.ref) || null,
      client: (raw.origin && raw.origin.client) || null,
      note_path: (raw.origin && raw.origin.note_path) || null,
    },
    related: Array.isArray(raw.related) ? raw.related : [],
    goal: raw.goal != null ? raw.goal : null,
    due: raw.due || null,
    snooze_until: raw.snooze_until || null,
    needs_review: !!raw.needs_review,
    created_at: raw.created_at || ts,
    updated_at: ts,
    done_at: status === 'done' ? (raw.done_at || ts) : null,
  };
}

function addManual(payload) {
  return mutate(store => {
    const item = normalizeItem({ ...payload, source: 'manual', needs_review: false });
    store.items.push(item);
    return item;
  });
}

function updateTodo(id, patch) {
  return mutate(store => {
    const it = store.items.find(x => x.id === id);
    if (!it) throw new Error('tarefa nao encontrada: ' + id);
    if (patch.status !== undefined) {
      if (!STATUSES.has(patch.status)) throw new Error('status invalido: ' + patch.status);
      it.status = patch.status;
      it.done_at = patch.status === 'done' ? nowISO() : null;
      if (patch.status !== 'snoozed') it.snooze_until = null;
    }
    if (patch.title !== undefined) {
      const t = String(patch.title).trim();
      if (!t) throw new Error('titulo obrigatorio');
      it.title = t.slice(0, 300);
    }
    if (patch.due !== undefined) it.due = patch.due || null;
    if (patch.snooze_until !== undefined) {
      it.snooze_until = patch.snooze_until || null;
      if (it.snooze_until) it.status = 'snoozed';
    }
    if (patch.needs_review !== undefined) it.needs_review = !!patch.needs_review;
    if (patch.goal !== undefined) it.goal = patch.goal;
    it.updated_at = nowISO();
    return it;
  });
}

function deleteTodo(id) {
  return mutate(store => {
    const i = store.items.findIndex(x => x.id === id);
    if (i < 0) throw new Error('tarefa nao encontrada: ' + id);
    const [gone] = store.items.splice(i, 1);
    return gone;
  });
}

/* mergeIngested: o coracao da confiabilidade.
   Insere apenas o que e novo. Nunca toca no status do que ja existe, nunca
   remove nada, e nunca recria algo que o Victor ja concluiu (checagem por
   titulo normalizado, que pega a mesma pendencia repetida em dias diferentes). */
function mergeIngested(candidates) {
  return mutate(store => {
    const byKey = new Set(store.items.map(i => i.dedupe_key));
    const byTitle = new Set(store.items.map(i => titleKey(i.title)));
    const added = [];
    const skipped = [];
    for (const c of candidates) {
      if (!c || !c.title || !c.dedupe_key) continue;
      if (byKey.has(c.dedupe_key)) { skipped.push({ title: c.title, why: 'dedupe_key' }); continue; }
      if (byTitle.has(titleKey(c.title))) { skipped.push({ title: c.title, why: 'titulo-ja-existe' }); continue; }
      const item = normalizeItem(c);
      store.items.push(item);
      byKey.add(item.dedupe_key);
      byTitle.add(titleKey(item.title));
      added.push(item);
    }
    return { added: added.length, skipped: skipped.length, addedItems: added, skippedItems: skipped };
  });
}

/* Tarefas adiadas cujo prazo chegou voltam para 'open' sozinhas. */
function wakeSnoozed() {
  const store = readStore();
  const t = today();
  const due = store.items.filter(i => i.status === 'snoozed' && i.snooze_until && i.snooze_until <= t);
  if (!due.length) return 0;
  return mutate(s => {
    let n = 0;
    for (const it of s.items) {
      if (it.status === 'snoozed' && it.snooze_until && it.snooze_until <= t) {
        it.status = 'open'; it.snooze_until = null; it.updated_at = nowISO(); n++;
      }
    }
    return n;
  });
}

module.exports = {
  STATE_DIR, MISSION_FILE, TODOS_FILE,
  nowISO, today, slug, titleKey, atomicWriteJSON,
  readMission, readStore, addManual, updateTodo, deleteTodo, mergeIngested, wakeSnoozed,
};
