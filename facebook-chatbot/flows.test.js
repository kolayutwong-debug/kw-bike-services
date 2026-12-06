'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const bot = require('./flows');

// 10:00 น. เวลาไทย (03:00 UTC) = เวลาทำการ
const OPEN = Date.UTC(2026, 11, 6, 3, 0, 0);

function chat(steps, start) {
  let state = start || null;
  const outs = [];
  for (const ev of steps) {
    const r = bot.handle(state, typeof ev === 'string' ? { type: 'text', text: ev } : ev, OPEN);
    state = r.state;
    outs.push(r);
  }
  return { state, outs, last: outs[outs.length - 1] };
}
const allText = (r) => r.replies.map((x) => x.text).join('\n');
const tap = (payload, text) => ({ type: 'payload', payload, text });

test('ทุกปุ่ม quick reply ยาวไม่เกิน 20 ตัวอักษร และไม่เกิน 13 ปุ่ม', () => {
  const inputs = ['สวัสดี', 'งานด่วน', 'จองคิว', 'ราคา', 'เปลี่ยนยาง', tap('SPECIAL'), tap('CUSTOM'), tap('LOCATION')];
  for (const i of inputs) {
    const r = bot.handle(null, typeof i === 'string' ? { type: 'text', text: i } : i, OPEN);
    for (const rep of r.replies) {
      if (!rep.quickReplies) continue;
      assert.ok(rep.quickReplies.length <= 13);
      for (const q of rep.quickReplies) assert.ok(q.title.length <= 20, q.title + ' ยาว ' + q.title.length);
    }
  }
});

test('คลิกโฆษณาที่ใส่ ref=CUSTOM แสดงบริการแต่งรถ และจำที่มาของโฆษณา', () => {
  const r = bot.handle(null, { type: 'referral', referral: { ref: 'custom', adId: '123', source: 'ADS' } }, OPEN);
  assert.match(allText(r), /Customized Service/);
  assert.equal(r.state.source.adId, '123');
});

test('คลิกโฆษณาที่ไม่มี ref ได้ข้อความต้อนรับ', () => {
  const r = bot.handle(null, { type: 'referral', referral: { adId: '9', source: 'ADS' } }, OPEN);
  assert.match(allText(r), /จากโฆษณา/);
  assert.equal(r.replies[0].quickReplies.length, 7);
});

test('จองคิวครบขั้นตอน ได้ action booking พร้อมข้อมูลโฆษณา', () => {
  const start = bot.handle(null, { type: 'referral', referral: { ref: 'BOOK', adId: 'ad1' } }, OPEN).state;
  const { last, state } = chat(
    [tap('BOOK_QUICK'), 'Wave 110i เปลี่ยนยางหลัง', tap('DATE_TOMORROW', 'พรุ่งนี้'), 'สมชาย', '+66 81-234-5678', tap('CONFIRM_YES')],
    start
  );
  const booking = last.actions.find((a) => a.type === 'booking').booking;
  assert.equal(booking.bike, 'Wave 110i เปลี่ยนยางหลัง');
  assert.equal(booking.date, 'พรุ่งนี้');
  assert.equal(booking.phone, '0812345678');
  assert.equal(booking.source.adId, 'ad1');
  assert.match(booking.service, /Quick/);
  assert.equal(state.step, 'idle');
});

test('เบอร์โทรผิด ถามใหม่ และพิมพ์ยกเลิกได้ระหว่างจอง', () => {
  const { outs, state } = chat(['อยากจองคิว', tap('BOOK_SPECIAL'), 'PCX เครื่องดับ', 'บ่ายนี้', 'เอ', '1234', 'ยกเลิก']);
  assert.match(allText(outs[5]), /ไม่ถูกต้อง/);
  assert.match(allText(outs[6]), /ยกเลิกเรียบร้อย/);
  assert.equal(state.step, 'idle');
});

test('ถามบริการเฉพาะ ตอบระยะเวลาจากหน้าเว็บ', () => {
  assert.match(allText(chat(['เปลี่ยนน้ำมันเครื่องใช้เวลานานไหม']).last), /20–30 นาที/);
  assert.match(allText(chat(['เติมลมยางได้ไหม']).last), /เติมลมยาง/);
  assert.match(allText(chat(['ล้างหัวฉีดด้วย']).last), /เชื้อเพลิง/);
});

test('ถามราคา → รอข้อมูล → ส่งต่อแอดมินและบอทเงียบ', () => {
  const { outs, state } = chat(['เปลี่ยนท่อราคาเท่าไหร่', 'Click 125i ปี 2022', 'มีรูปให้ดูด้วย']);
  assert.match(allText(outs[0]), /ประเมินราคา/);
  assert.ok(outs[1].actions.some((a) => a.type === 'lead' && a.context === 'เปลี่ยนท่อไอเสีย'));
  assert.ok(outs[1].actions.some((a) => a.type === 'handoff'));
  assert.equal(outs[2].replies.length, 0); // ช่วงแอดมินดูแล บอทไม่ตอบ
  assert.ok(state.pausedUntil > OPEN);
});

test('พิมพ์ "เมนู" หรือกดปุ่ม ทำให้บอทกลับมาตอบหลังส่งต่อแอดมิน', () => {
  const paused = chat(['แอดมิน']).state;
  assert.equal(bot.handle(paused, { type: 'text', text: 'ยังอยู่ไหม' }, OPEN).replies.length, 0);
  assert.ok(bot.handle(paused, { type: 'text', text: 'เมนู' }, OPEN).replies.length > 0);
  assert.ok(bot.handle(paused, tap('BOOK'), OPEN).replies.length > 0);
});

test('ไม่เข้าใจ 2 ครั้งติด ส่งต่อแอดมินอัตโนมัติ', () => {
  const { outs } = chat(['asdfgh', 'qwerty']);
  assert.equal(outs[0].actions.length, 0);
  assert.ok(outs[1].actions.some((a) => a.type === 'handoff' && a.reason === 'not_understood'));
});

test('ส่งรูปมา ส่งต่อแอดมิน', () => {
  const r = bot.handle(null, { type: 'attachment', attachments: ['image'] }, OPEN);
  assert.ok(r.actions.some((a) => a.type === 'handoff'));
});

test('นอกเวลาทำการ แจ้งลูกค้าว่าจะตอบในเวลาทำการ', () => {
  const night = Date.UTC(2026, 11, 6, 15, 0, 0); // 22:00 น.
  assert.match(allText(bot.handle(null, { type: 'text', text: 'แอดมิน' }, night)), /นอกเวลาทำการ/);
});

test('ข้อความต้อนรับ ที่อยู่ และเวลาเปิด', () => {
  assert.match(allText(chat(['สวัสดีครับ']).last), /KW Bike Shop/);
  assert.match(allText(chat(['ร้านอยู่ไหนครับ']).last), /สะพานดำ/);
  assert.match(allText(chat(['เปิดกี่โมง']).last), /09\.00–18\.00/);
});
