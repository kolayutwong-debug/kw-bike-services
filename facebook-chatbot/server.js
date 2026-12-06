/*
 * KW Bike Shop – Messenger webhook สำหรับตอบแชทจากโฆษณา Facebook (Click-to-Messenger)
 * ไม่ต้องติดตั้งแพ็กเกจเพิ่ม ใช้ Node.js 18 ขึ้นไป
 *
 *   PAGE_ACCESS_TOKEN=... VERIFY_TOKEN=... APP_SECRET=... node server.js
 */
'use strict';

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const bot = require('./flows');

loadDotEnv(path.join(__dirname, '.env'));

const PORT = Number(process.env.PORT || 3000);
const PAGE_ACCESS_TOKEN = process.env.PAGE_ACCESS_TOKEN || '';
const VERIFY_TOKEN = process.env.VERIFY_TOKEN || '';
const APP_SECRET = process.env.APP_SECRET || '';
const GRAPH_VERSION = process.env.GRAPH_VERSION || 'v23.0';
const NOTIFY_WEBHOOK_URL = process.env.NOTIFY_WEBHOOK_URL || ''; // เช่น Google Apps Script ที่บันทึกลง Google Sheets
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const BOT_TAG = 'kwbot'; // ติดไว้ใน metadata เพื่อแยกข้อความของบอทออกจากข้อความที่แอดมินพิมพ์เอง

if (!PAGE_ACCESS_TOKEN || !VERIFY_TOKEN) {
  console.error('ต้องตั้งค่า PAGE_ACCESS_TOKEN และ VERIFY_TOKEN (ดู .env.example)');
  process.exit(1);
}
if (!APP_SECRET) console.warn('⚠️  ไม่ได้ตั้ง APP_SECRET: จะไม่ตรวจลายเซ็นคำขอ (ใช้ได้แค่ตอนทดสอบ)');

fs.mkdirSync(DATA_DIR, { recursive: true });

// ───────── สถานะการคุยของลูกค้าแต่ละคน (เก็บลงไฟล์) ─────────
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const states = new Map(Object.entries(readJson(STATE_FILE, {})));
let saveTimer = null;
function saveStates() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.writeFile(STATE_FILE, JSON.stringify(Object.fromEntries(states)), (e) => e && console.error('save state', e));
  }, 500);
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    clearTimeout(saveTimer);
    fs.writeFileSync(STATE_FILE, JSON.stringify(Object.fromEntries(states)));
    process.exit(0);
  });
}

// คิวต่อผู้ใช้ เพื่อให้ข้อความของคนเดียวกันถูกประมวลผลตามลำดับ
const queues = new Map();
function enqueue(psid, task) {
  const prev = queues.get(psid) || Promise.resolve();
  const next = prev.then(task).catch((e) => console.error('[' + psid + ']', e));
  queues.set(psid, next);
  next.finally(() => queues.get(psid) === next && queues.delete(psid));
}

const seenMids = new Set();
function seen(mid) {
  if (!mid) return false;
  if (seenMids.has(mid)) return true;
  seenMids.add(mid);
  if (seenMids.size > 5000) seenMids.delete(seenMids.values().next().value);
  return false;
}

// ───────── HTTP server ─────────
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, 'ok');

  if (req.method === 'GET' && url.pathname === '/webhook') {
    const ok = url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === VERIFY_TOKEN;
    return ok ? send(res, 200, url.searchParams.get('hub.challenge') || '') : send(res, 403, 'forbidden');
  }

  if (req.method === 'POST' && url.pathname === '/webhook') {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 1e6) req.destroy();
      else chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks);
      if (APP_SECRET && !validSignature(raw, req.headers['x-hub-signature-256'])) return send(res, 403, 'bad signature');
      let body;
      try {
        body = JSON.parse(raw.toString('utf8'));
      } catch {
        return send(res, 400, 'bad json');
      }
      send(res, 200, 'EVENT_RECEIVED'); // ตอบ Facebook ทันที แล้วค่อยประมวลผล
      if (body.object === 'page') for (const entry of body.entry || []) for (const ev of entry.messaging || []) dispatch(ev);
    });
    return;
  }

  send(res, 404, 'not found');
});

server.listen(PORT, () => console.log('KW Bike bot ฟังอยู่ที่ http://localhost:' + PORT + '/webhook'));

// ───────── แปลง event ของ Messenger → event ของบอท ─────────
function dispatch(ev) {
  const msg = ev.message;

  // ข้อความที่เพจส่งออกไป (echo): ถ้าไม่ใช่บอทส่ง แปลว่าแอดมินตอบเอง → ให้บอทเงียบ
  if (msg && msg.is_echo) {
    if (msg.metadata !== BOT_TAG && ev.recipient && ev.recipient.id) {
      const psid = ev.recipient.id;
      enqueue(psid, async () => {
        const st = states.get(psid) || bot.newState();
        st.pausedUntil = Date.now() + bot.SHOP.handoffHours * 3600 * 1000;
        st.step = 'idle';
        states.set(psid, st);
        saveStates();
      });
    }
    return;
  }

  const psid = ev.sender && ev.sender.id;
  if (!psid || (msg && seen(msg.mid))) return;

  let event = null;
  const ref = ev.referral || (ev.postback && ev.postback.referral) || (msg && msg.referral);
  const referral = ref ? { ref: ref.ref || null, adId: ref.ad_id || null, source: ref.source || null } : undefined;

  if (ev.postback) {
    event = { type: 'payload', payload: ev.postback.payload, text: ev.postback.title, referral };
  } else if (msg && msg.quick_reply) {
    event = { type: 'payload', payload: msg.quick_reply.payload, text: msg.text, referral };
  } else if (msg && msg.text) {
    event = { type: 'text', text: msg.text, referral };
  } else if (msg && msg.attachments) {
    if (msg.sticker_id) return; // สติกเกอร์ (เช่น 👍) ไม่ต้องตอบ
    event = { type: 'attachment', attachments: msg.attachments.map((a) => a.type), referral };
  } else if (ev.referral) {
    event = { type: 'referral', referral };
  }
  if (!event) return; // delivery / read / อื่นๆ

  enqueue(psid, () => respond(psid, event));
}

async function respond(psid, event) {
  const result = bot.handle(states.get(psid), event, Date.now());
  states.set(psid, result.state);
  saveStates();

  if (result.replies.length) await senderAction(psid, 'typing_on');
  for (const r of result.replies) await sendMessage(psid, r);

  for (const action of result.actions) {
    const record = Object.assign({ psid, at: new Date().toISOString() }, action);
    fs.appendFile(path.join(DATA_DIR, action.type === 'booking' ? 'bookings.jsonl' : 'leads.jsonl'), JSON.stringify(record) + '\n', () => {});
    console.log('[' + action.type + ']', JSON.stringify(record));
    if (NOTIFY_WEBHOOK_URL) {
      fetch(NOTIFY_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(record) }).catch(
        (e) => console.error('notify', e.message)
      );
    }
  }
}

// ───────── Send API ─────────
async function graph(body) {
  const res = await fetch('https://graph.facebook.com/' + GRAPH_VERSION + '/me/messages?access_token=' + encodeURIComponent(PAGE_ACCESS_TOKEN), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) console.error('Send API', res.status, await res.text());
}

function sendMessage(psid, reply) {
  const message = { text: reply.text.slice(0, 2000), metadata: BOT_TAG };
  if (reply.quickReplies && reply.quickReplies.length) {
    message.quick_replies = reply.quickReplies.slice(0, 13).map((q) => ({ content_type: 'text', title: q.title, payload: q.payload }));
  }
  return graph({ recipient: { id: psid }, messaging_type: 'RESPONSE', message });
}

function senderAction(psid, action) {
  return graph({ recipient: { id: psid }, sender_action: action });
}

// ───────── utils ─────────
function validSignature(raw, header) {
  if (!header || !header.startsWith('sha256=')) return false;
  const expected = Buffer.from('sha256=' + crypto.createHmac('sha256', APP_SECRET).update(raw).digest('hex'));
  const got = Buffer.from(header);
  return got.length === expected.length && crypto.timingSafeEqual(got, expected);
}

function send(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
