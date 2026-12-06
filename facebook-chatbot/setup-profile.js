/*
 * ตั้งค่าหน้าแชต Messenger ของเพจ (รันครั้งเดียว หรือรันใหม่เมื่อแก้ข้อความ)
 *   - ปุ่ม "เริ่มต้นใช้งาน" (Get Started)
 *   - ข้อความต้อนรับ (Greeting)
 *   - คำถามแนะนำ (Ice Breakers)
 *   - เมนูถาวร (Persistent Menu)
 *
 *   PAGE_ACCESS_TOKEN=... node setup-profile.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
const TOKEN = process.env.PAGE_ACCESS_TOKEN;
const GRAPH_VERSION = process.env.GRAPH_VERSION || 'v23.0';
if (!TOKEN) {
  console.error('ต้องตั้งค่า PAGE_ACCESS_TOKEN');
  process.exit(1);
}

const profile = {
  get_started: { payload: 'GET_STARTED' },
  greeting: [
    { locale: 'default', text: 'สวัสดีครับ {{user_first_name}} 🙏 KW Bike Shop นครสวรรค์ ขาย–ซ่อม–แต่งมอเตอร์ไซค์ทุกยี่ห้อ ทักมาได้เลยครับ' },
  ],
  ice_breakers: [
    {
      locale: 'default',
      call_to_actions: [
        { question: '📅 อยากจองคิวซ่อม/เช็ครถ', payload: 'BOOK' },
        { question: '💰 ขอราคา/ประเมินค่าซ่อม', payload: 'PRICE' },
        { question: '🎨 สนใจแต่งรถ', payload: 'CUSTOM' },
        { question: '📍 ร้านอยู่ไหน เปิดกี่โมง', payload: 'LOCATION' },
      ],
    },
  ],
  persistent_menu: [
    {
      locale: 'default',
      composer_input_disabled: false,
      call_to_actions: [
        { type: 'postback', title: '🏠 เมนูหลัก', payload: 'MENU' },
        { type: 'postback', title: '📅 จองคิว', payload: 'BOOK' },
        { type: 'postback', title: '👤 คุยกับแอดมิน', payload: 'HUMAN' },
      ],
    },
  ],
};

(async () => {
  const res = await fetch('https://graph.facebook.com/' + GRAPH_VERSION + '/me/messenger_profile?access_token=' + encodeURIComponent(TOKEN), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  });
  console.log(res.status, await res.text());
  if (!res.ok) process.exit(1);
})();
