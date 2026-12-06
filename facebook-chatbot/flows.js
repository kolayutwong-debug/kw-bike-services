/*
 * KW Bike Shop – ตรรกะบอทตอบแชท (ใช้ได้ทั้งบนเซิร์ฟเวอร์ Node และใน simulator.html)
 *
 * handle(state, event, now) -> { state, replies, actions }
 *   event:   { type: 'text'|'payload'|'referral'|'attachment', text?, payload?, referral?: { ref, adId, source } }
 *   replies: [{ text, quickReplies?: [{ title, payload }] }]
 *   actions: [{ type: 'booking'|'lead'|'handoff', ... }]  -> เซิร์ฟเวอร์เอาไปบันทึก/แจ้งเตือนต่อ
 *
 * แก้ข้อมูลร้านได้ที่ SHOP และรายการบริการได้ที่ SERVICES ด้านล่าง
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KWBot = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ───────────────────────── ข้อมูลร้าน (แก้ตรงนี้) ─────────────────────────
  const SHOP = {
    name: 'KW Bike Shop',
    phone: '062-000-0000',
    line: 'https://lin.ee/xxxxxx',
    bookingForm: 'https://forms.gle/kwbikebooking',
    address: 'สะพานดำ นครสวรรค์',
    mapUrl: '', // ใส่ลิงก์ Google Maps ของร้าน
    hoursText: 'เปิดทุกวัน 09.00–18.00 น.',
    openHour: 9,
    closeHour: 18,
    handoffHours: 12, // บอทหยุดตอบกี่ชั่วโมงหลังส่งต่อให้แอดมิน
  };

  const CATEGORIES = {
    QUICK: {
      title: '⚡ Quick Service (งานด่วน รอรับได้)',
      intro: 'งานบำรุงรักษาทั่วไป ไม่ต้องนัดล่วงหน้า นั่งรอรับรถได้เลยครับ (มีที่นั่งในร่ม Wi‑Fi น้ำดื่มฟรี)',
      highlight: 'ใช้อะไหล่คุณภาพ ราคาโปร่งใส มีใบเสร็จทุกครั้ง',
      qrTitle: '⚡ งานด่วน',
    },
    SPECIAL: {
      title: '🔧 Special Service (งานซ่อมเชิงลึก)',
      intro: 'งานซ่อมซับซ้อน โดยช่างประสบการณ์กว่า 10 ปี พร้อมเครื่องมือสแกน/ทดสอบเครื่องยนต์',
      highlight: 'อะไหล่แท้/OEM • รับประกันงานซ่อม 3–6 เดือน • มีบริการรับ–ส่งรถในนครสวรรค์สำหรับงานซ่อมใหญ่',
      qrTitle: '🔧 ซ่อมเชิงลึก',
    },
    CUSTOM: {
      title: '🎨 Customized Service (ตกแต่งรถ)',
      intro: 'แต่งรถให้มีสไตล์เฉพาะตัว มีทีมช่วยออกแบบ ดูตัวอย่างก่อนตัดสินใจ ปรึกษาฟรี',
      highlight: 'สีเกรดพรีเมียม สติกเกอร์กันน้ำ ไฟ LED ประหยัดพลังงาน มีแพ็กเกจหลายระดับ',
      qrTitle: '🎨 แต่งรถ',
    },
  };

  // เรียงจาก keyword ที่เจาะจงกว่าไปหาแบบกว้าง (เช่น "ลมยาง" ก่อน "ยาง")
  const SERVICES = [
    { cat: 'QUICK', name: 'เติมลมยาง', time: '5–10 นาที', detail: 'ตรวจสอบและเติมลมยาง พร้อมเช็คความสึกหรอ', kw: ['ลมยาง', 'เติมลม', 'ยางแบน', 'ยางรั่ว'] },
    { cat: 'QUICK', name: 'เปลี่ยนยาง', time: '30–45 นาที', detail: 'ยางทุกขนาด ทั้งหน้าและหลัง พร้อมตั้งศูนย์ล้อ', kw: ['ยาง'] },
    { cat: 'QUICK', name: 'เปลี่ยนน้ำมันเครื่อง', time: '20–30 นาที', detail: 'น้ำมันเครื่องคุณภาพสูง พร้อมเช็คน้ำมันเกียร์และน้ำมันเบรก', kw: ['น้ำมันเครื่อง', 'ถ่ายน้ำมัน', 'เปลี่ยนน้ำมัน', 'น้ำมันเกียร์'] },
    { cat: 'QUICK', name: 'เปลี่ยนผ้าเบรก', time: '30–45 นาที', detail: 'ผ้าเบรกหน้า–หลัง มาตรฐาน OEM', kw: ['ผ้าเบรก'] },
    { cat: 'SPECIAL', name: 'ซ่อมระบบเบรก', time: '2–4 ชั่วโมง', detail: 'คาลิปเปอร์ จานเบรก ปั๊มเบรก สายเบรก', kw: ['เบรก', 'คาลิปเปอร์', 'จานเบรก', 'ปั๊มเบรก'] },
    { cat: 'QUICK', name: 'เปลี่ยนหลอดไฟ', time: '10–15 นาที', detail: 'หลอดไฟหน้า ไฟท้าย ไฟเลี้ยว', kw: ['หลอดไฟ', 'ไฟขาด', 'ไฟไม่ติด'] },
    { cat: 'CUSTOM', name: 'ติดตั้งไฟ LED', time: '2–4 ชั่วโมง', detail: 'ไฟตกแต่ง ไฟใต้ท้อง ไฟเส้น', kw: ['led', 'ไฟแต่ง', 'ไฟเส้น', 'ไฟใต้ท้อง'] },
    { cat: 'CUSTOM', name: 'ขัดไฟหน้า', time: '30–60 นาที', detail: 'คืนความใสให้ไฟหน้าที่เหลืองหรือขุ่น', kw: ['ขัดไฟ', 'ไฟหน้าเหลือง', 'ไฟหน้าขุ่น'] },
    { cat: 'SPECIAL', name: 'ซ่อมระบบไฟฟ้า', time: '2–6 ชั่วโมง', detail: 'วินิจฉัยและซ่อมไดชาร์จ รีเลย์ CDI ระบบสายไฟ', kw: ['ไดชาร์จ', 'cdi', 'รีเลย์', 'สายไฟ', 'แบตหมด', 'แบตเตอรี่', 'ไฟช็อต', 'ไฟฟ้า'] },
    { cat: 'QUICK', name: 'ตรวจเช็คระบบไฟ', time: '15–30 นาที', detail: 'ไฟหน้า ไฟเลี้ยว ไฟเบรก และระบบไฟฟ้า', kw: ['ไฟเลี้ยว', 'ไฟเบรก', 'เช็คไฟ', 'ระบบไฟ'] },
    { cat: 'QUICK', name: 'ล้างรถ', time: '15–20 นาที', detail: 'ฉีดแรงดันสูง พร้อมเช็ดขัดเงา', kw: ['ล้างรถ', 'ฉีดน้ำ', 'ขัดเงา'] },
    { cat: 'QUICK', name: 'ปรับตั้งคาร์บูเรเตอร์', time: '30–45 นาที', detail: 'ปรับให้เครื่องยนต์ทำงานเต็มประสิทธิภาพ', kw: ['คาร์บู', 'จูน'] },
    { cat: 'SPECIAL', name: 'ซ่อมเครื่องยนต์', time: '1–3 วัน', detail: 'ถอดประกอบเครื่อง ซ่อมลูกสูบ ก้านสูบ วาล์ว ปะเก็น', kw: ['ลูกสูบ', 'ก้านสูบ', 'วาล์ว', 'ปะเก็น', 'โอเวอร์ฮอล', 'ยกเครื่อง', 'ควันขาว', 'เครื่องดับ', 'สตาร์ทไม่ติด', 'ซ่อมเครื่อง', 'เครื่องยนต์'] },
    { cat: 'SPECIAL', name: 'ถอดล้างเครื่อง', time: '1–2 วัน', detail: 'ถอดล้างเครื่องยนต์ทั้งหมด ทำความสะอาดคราบคาร์บอน', kw: ['คาร์บอน', 'ล้างเครื่อง'] },
    { cat: 'SPECIAL', name: 'ซ่อมชุดขับเคลื่อน', time: '1–2 ชั่วโมง', detail: 'เปลี่ยนโซ่ สเตอร์หน้า–หลัง ตั้งศูนย์โซ่', kw: ['โซ่', 'สเตอร์', 'สายพาน'] },
    { cat: 'SPECIAL', name: 'ซ่อมระบบกันสะเทือน', time: '2–4 ชั่วโมง', detail: 'เปลี่ยนโช้คหน้า–หลัง ซ่อมโช้ครั่ว เปลี่ยนน้ำมันโช้ค', kw: ['โช้ค', 'โช๊ค', 'กันสะเทือน'] },
    { cat: 'SPECIAL', name: 'ซ่อมคลัตช์', time: '2–4 ชั่วโมง', detail: 'ผ้าคลัตช์ สปริงคลัตช์ ปั๊มคลัตช์', kw: ['คลัตช์', 'คลัทช์', 'ครัช'] },
    { cat: 'SPECIAL', name: 'ซ่อมระบบหล่อเย็น', time: '1–2 ชั่วโมง', detail: 'หม้อน้ำ น้ำยาหล่อเย็น ปั๊มน้ำ', kw: ['หม้อน้ำ', 'หล่อเย็น', 'ความร้อนขึ้น'] },
    { cat: 'SPECIAL', name: 'ซ่อมระบบเชื้อเพลิง', time: '2–4 ชั่วโมง', detail: 'ล้างหัวฉีด ซ่อมปั๊มน้ำมัน เปลี่ยนกรองน้ำมัน', kw: ['หัวฉีด', 'ปั๊มติ๊ก', 'กรองน้ำมัน', 'เชื้อเพลิง'] },
    { cat: 'CUSTOM', name: 'ทำสีรถรอบคัน', time: '3–5 วัน', detail: 'พ่นสีทั้งคัน เลือกสีได้ พร้อมเคลือบเงา', kw: ['ทำสี', 'พ่นสี', 'สีรถ'] },
    { cat: 'CUSTOM', name: 'ติดสติกเกอร์ลาย', time: '1–2 วัน', detail: 'ลายกราฟิก ลายธงชาติ ตามสไตล์ที่ต้องการ', kw: ['สติกเกอร์', 'สติ๊กเกอร์', 'ลายรถ', 'แรป', 'wrap'] },
    { cat: 'CUSTOM', name: 'เปลี่ยนท่อไอเสีย', time: '2–3 ชั่วโมง', detail: 'ท่อสปอร์ต เพิ่มเสียงทุ้มและสมรรถนะ', kw: ['ท่อ'] },
    { cat: 'CUSTOM', name: 'เปลี่ยนกระจกมองข้าง', time: '~30 นาที', detail: 'กระจกสปอร์ต กระจกพับได้', kw: ['กระจก'] },
    { cat: 'CUSTOM', name: 'ติดตั้งแฮนด์', time: '1–2 ชั่วโมง', detail: 'แฮนด์สปอร์ต แฮนด์สูง ตามสไตล์', kw: ['แฮนด์'] },
    { cat: 'CUSTOM', name: 'เปลี่ยน/หุ้มเบาะ', time: '1–2 วัน', detail: 'หุ้มใหม่หรือเปลี่ยนทั้งตัว เลือกสีและลายได้', kw: ['เบาะ'] },
    { cat: 'CUSTOM', name: 'ติดตั้งกล่องท้าย', time: '~1 ชั่วโมง', detail: 'เลือกขนาดและรุ่นตามการใช้งาน', kw: ['กล่องท้าย', 'ปี๊บ'] },
    { cat: 'QUICK', name: 'ตรวจเช็คทั่วไป', time: '15–20 นาที', detail: 'เช็คสภาพรถโดยรวม เบรก โซ่ สายพาน ระบบไฟ', kw: ['เช็คระยะ', 'เช็คสภาพ', 'ตรวจเช็ค', 'เช็ครถ'] },
  ];

  // ───────────────────────── คำค้น (intent) ─────────────────────────
  const KW = {
    human: ['แอดมิน', 'admin', 'คุยกับคน', 'เจ้าหน้าที่', 'พนักงาน', 'ติดต่อคน', 'ขอคุยกับ', 'คนจริง'],
    booking: ['จอง', 'คิว', 'นัด', 'ว่างไหม', 'ว่างมั้ย', 'ว่างมั๊ย', 'เข้าร้าน', 'เอารถเข้า'],
    location: ['อยู่ไหน', 'อยู่ที่ไหน', 'ที่อยู่', 'แผนที่', 'พิกัด', 'ทางไป', 'ไปยังไง', 'โลเคชั่น', 'location', 'map', 'ร้านอยู่'],
    hours: ['กี่โมง', 'เวลาเปิด', 'เปิดไหม', 'เปิดมั้ย', 'เปิดมั๊ย', 'เปิดวัน', 'วันหยุด', 'หยุดวัน', 'เปิดร้าน', 'ปิดร้าน'],
    price: ['ราคา', 'เท่าไหร่', 'เท่าไร', 'กี่บาท', 'ค่าใช้จ่าย', 'ค่าซ่อม', 'ค่าแรง', 'ค่าบริการ', 'งบ', 'โปร', 'ส่วนลด'],
    warranty: ['รับประกัน', 'ประกัน'],
    pickup: ['รับส่งรถ', 'รับ-ส่ง', 'รับรถถึง', 'มารับรถ', 'ไปรับ', 'ยกรถ', 'รถเสียกลางทาง'],
    brands: ['ยี่ห้อ', 'รับซ่อมไหม', 'รับซ่อมมั้ย', 'bigbike', 'บิ๊กไบค์', 'honda', 'yamaha', 'ฮอนด้า', 'ยามาฮ่า'],
    QUICK: ['งานด่วน', 'รอรับ', 'quick'],
    SPECIAL: ['ซ่อมใหญ่', 'เชิงลึก', 'special', 'อาการ', 'เสียงดัง', 'ซ่อม'],
    CUSTOM: ['แต่ง', 'custom', 'ซิ่ง', 'สวย'],
    thanks: ['ขอบคุณ', 'ขอบใจ', 'thank', 'thx', 'โอเค', 'ok', 'ได้ครับ', 'ได้ค่ะ', 'รับทราบ'],
    greet: ['สวัสดี', 'หวัดดี', 'hello', 'hi', 'สอบถาม', 'ดีครับ', 'ดีค่ะ', 'ดีคับ'],
  };

  const MENU_WORDS = ['เมนู', 'menu', 'เริ่มใหม่', 'start', 'กลับ'];
  const CANCEL_WORDS = ['ยกเลิก', 'cancel', 'ไม่จองแล้ว'];

  // ───────────────────────── ตัวช่วย ─────────────────────────
  const qr = (title, payload) => ({ title, payload });
  const MAIN_QR = [
    qr(CATEGORIES.QUICK.qrTitle, 'QUICK'),
    qr(CATEGORIES.SPECIAL.qrTitle, 'SPECIAL'),
    qr(CATEGORIES.CUSTOM.qrTitle, 'CUSTOM'),
    qr('📅 จองคิว', 'BOOK'),
    qr('💰 ถามราคา', 'PRICE'),
    qr('📍 ที่อยู่/เวลาเปิด', 'LOCATION'),
    qr('👤 คุยกับแอดมิน', 'HUMAN'),
  ];
  const AFTER_QR = [qr('📅 จองคิว', 'BOOK'), qr('💰 ถามราคา', 'PRICE'), qr('🏠 เมนูหลัก', 'MENU')];

  function normalize(text) {
    return String(text || '').toLowerCase().replace(/\s+/g, '');
  }
  const hasAny = (norm, words) => words.some((w) => norm.includes(w));

  function newState() {
    return { step: 'idle', booking: {}, ctx: null, misses: 0, pausedUntil: 0, source: null };
  }

  function bangkokHour(now) {
    return new Date(now + 7 * 3600 * 1000).getUTCHours();
  }
  function isOpen(now) {
    const h = bangkokHour(now);
    return h >= SHOP.openHour && h < SHOP.closeHour;
  }

  function findService(norm) {
    return SERVICES.find((s) => hasAny(norm, s.kw)) || null;
  }

  function normalizePhone(text) {
    let d = String(text || '').replace(/\D/g, '');
    if (d.startsWith('66') && d.length === 11) d = '0' + d.slice(2);
    return /^0\d{8,9}$/.test(d) ? d : null;
  }

  const catLabel = (cat) => (CATEGORIES[cat] ? CATEGORIES[cat].title : cat);

  // ───────────────────────── ข้อความชุดต่างๆ ─────────────────────────
  function welcome(say, fromAd) {
    say(
      'สวัสดีครับ 🙏 ขอบคุณที่ทัก ' + SHOP.name + (fromAd ? ' จากโฆษณานะครับ' : '') + '\n' +
        'ร้านขาย–ซ่อม–แต่งมอเตอร์ไซค์ทุกยี่ห้อ ประสบการณ์กว่า 10 ปี • ' + SHOP.address + '\n\n' +
        'สนใจบริการไหน เลือกด้านล่างหรือพิมพ์ถามได้เลยครับ 👇',
      MAIN_QR
    );
  }

  function showCategory(say, cat) {
    const c = CATEGORIES[cat];
    const items = SERVICES.filter((s) => s.cat === cat)
      .map((s) => '• ' + s.name + ' (' + s.time + ')')
      .join('\n');
    say(c.title + '\n' + c.intro + '\n\n' + items + '\n\n✅ ' + c.highlight, [
      qr('📅 จองคิว', 'BOOK_' + cat),
      qr('💰 ถามราคา', 'PRICE_' + cat),
      qr('🏠 เมนูหลัก', 'MENU'),
    ]);
  }

  function showLocation(say) {
    say(
      '📍 ' + SHOP.name + '\n' + SHOP.address + (SHOP.mapUrl ? '\nแผนที่: ' + SHOP.mapUrl : '') +
        '\n🕘 ' + SHOP.hoursText + '\n📞 ' + SHOP.phone + '\n💬 LINE: ' + SHOP.line,
      AFTER_QR
    );
  }

  // ───────────────────────── ตัวจัดการหลัก ─────────────────────────
  function handle(prev, ev, now) {
    now = now || Date.now();
    ev = ev || {};
    const s = Object.assign(newState(), prev || {});
    s.booking = Object.assign({}, s.booking);
    const out = { state: s, replies: [], actions: [] };
    const say = (text, quickReplies) =>
      out.replies.push(quickReplies ? { text, quickReplies } : { text });

    if (ev.referral) {
      s.source = {
        ref: ev.referral.ref || null,
        adId: ev.referral.adId || null,
        source: ev.referral.source || null,
        at: now,
      };
    }

    const text = String(ev.text || '').trim().slice(0, 500);
    const norm = normalize(text);
    let payload = ev.payload ? String(ev.payload).toUpperCase() : null;

    // คำสั่งที่ใช้ได้ทุกเวลา (พิมพ์เอง)
    if (!payload && norm) {
      if (MENU_WORDS.includes(norm)) payload = 'MENU';
      else if (hasAny(norm, KW.human)) payload = 'HUMAN';
      else if (s.step !== 'idle' && hasAny(norm, CANCEL_WORDS)) payload = 'CANCEL';
    }

    // ช่วงที่ส่งต่อให้แอดมินแล้ว: บอทเงียบ ยกเว้นลูกค้ากดปุ่ม/พิมพ์ "เมนู"
    if (s.pausedUntil && now < s.pausedUntil) {
      if (!payload || payload === 'HUMAN') return out;
      s.pausedUntil = 0;
    } else if (s.pausedUntil) {
      s.pausedUntil = 0;
    }

    const handoff = (reason, lead) => {
      const open = isOpen(now);
      say(
        'รับทราบครับ 👤 ส่งเรื่องให้แอดมินแล้ว จะรีบตอบกลับในแชตนี้' +
          (open ? 'โดยเร็วครับ' : '\nตอนนี้นอกเวลาทำการ (' + SHOP.hoursText + ') แอดมินจะตอบกลับในเวลาทำการครับ') +
          '\nหากด่วน โทร ' + SHOP.phone + ' ได้เลยครับ\n\n(พิมพ์ "เมนู" เพื่อกลับไปใช้เมนูอัตโนมัติ)'
      );
      s.step = 'idle';
      s.ctx = null;
      s.misses = 0;
      s.pausedUntil = now + SHOP.handoffHours * 3600 * 1000;
      out.actions.push(Object.assign({ type: 'handoff', reason, source: s.source }, lead || {}));
    };

    const startBooking = (cat) => {
      s.booking = { service: cat ? catLabel(cat) : null };
      s.misses = 0;
      if (cat) {
        s.step = 'b_bike';
        say('📅 จองคิว ' + catLabel(cat) + '\nรถรุ่นอะไร และต้องการทำอะไร/มีอาการอย่างไรครับ?\n(เช่น "Wave 110i เปลี่ยนยางหลัง")');
      } else {
        s.step = 'b_service';
        say('📅 ยินดีครับ ต้องการจองบริการแบบไหนครับ? (เลือก หรือพิมพ์บอกได้เลย)', [
          qr(CATEGORIES.QUICK.qrTitle, 'BOOK_QUICK'),
          qr(CATEGORIES.SPECIAL.qrTitle, 'BOOK_SPECIAL'),
          qr(CATEGORIES.CUSTOM.qrTitle, 'BOOK_CUSTOM'),
          qr('❌ ยกเลิก', 'CANCEL'),
        ]);
      }
    };

    const askPrice = (cat, service) => {
      s.step = 'price_wait';
      s.ctx = service ? service.name : cat ? catLabel(cat) : null;
      say(
        '💰 ค่าบริการขึ้นอยู่กับรุ่นรถและอะไหล่ที่ใช้ครับ\nรบกวนพิมพ์ "รุ่นรถ/ปี + งานที่ต้องการ" หรือส่งรูปอาการมาได้เลย แอดมินจะประเมินราคาให้ฟรีครับ 🙏',
        [qr('📅 จองคิวเลย', cat ? 'BOOK_' + cat : 'BOOK'), qr('🏠 เมนูหลัก', 'MENU')]
      );
    };

    const showService = (svc, withPrice) => {
      say(
        '🛠 ' + svc.name + '\n' + svc.detail + '\n⏱ ใช้เวลาประมาณ ' + svc.time + '\nหมวด: ' + catLabel(svc.cat),
        withPrice ? null : [qr('📅 จองคิว', 'BOOK_' + svc.cat), qr('💰 ถามราคา', 'PRICE_' + svc.cat), qr('🏠 เมนูหลัก', 'MENU')]
      );
      if (withPrice) askPrice(svc.cat, svc);
    };

    // ── 1) โฆษณาพาเข้ามา (ยังไม่มีข้อความ) ──
    if (ev.type === 'referral' && !text && !payload) {
      const ref = String((ev.referral && ev.referral.ref) || '').toUpperCase();
      s.step = 'idle';
      if (CATEGORIES[ref]) {
        say('สวัสดีครับ 🙏 ขอบคุณที่สนใจ ' + SHOP.name + ' นะครับ');
        showCategory(say, ref);
      } else if (ref === 'BOOK') {
        say('สวัสดีครับ 🙏 ขอบคุณที่สนใจ ' + SHOP.name + ' นะครับ');
        startBooking(null);
      } else if (ref === 'PRICE') {
        say('สวัสดีครับ 🙏 ขอบคุณที่สนใจ ' + SHOP.name + ' นะครับ');
        askPrice(null, null);
      } else {
        welcome(say, true);
      }
      return out;
    }

    // ── 2) ปุ่ม/payload ──
    if (payload) {
      // ระหว่างจองคิว: ปุ่มที่เป็นคำตอบของขั้นนั้นๆ
      if (s.step === 'b_service' && /^BOOK_(QUICK|SPECIAL|CUSTOM)$/.test(payload)) {
        startBooking(payload.slice(5));
        return out;
      }
      if (s.step === 'b_confirm' && payload === 'CONFIRM_YES') {
        const booking = Object.assign({}, s.booking, { source: s.source, createdAt: new Date(now).toISOString() });
        out.actions.push({ type: 'booking', booking });
        say(
          '✅ รับจองเรียบร้อยครับ คุณ' + booking.name + '\nทีมงานจะโทร/ทักกลับเพื่อยืนยันคิวที่เบอร์ ' + booking.phone +
            (isOpen(now) ? ' ภายในวันนี้ครับ' : ' ในเวลาทำการครับ') + '\n\n📍 ' + SHOP.address + ' • ' + SHOP.hoursText,
          [qr('📍 ดูที่อยู่ร้าน', 'LOCATION'), qr('🏠 เมนูหลัก', 'MENU')]
        );
        s.step = 'idle';
        s.booking = {};
        return out;
      }
      if (s.step === 'b_confirm' && payload === 'CONFIRM_EDIT') {
        startBooking(null);
        return out;
      }
      if (s.step === 'b_date' && payload.startsWith('DATE_')) {
        // ใช้ข้อความบนปุ่มเป็นคำตอบ (ข้อความจะส่งมาพร้อม payload)
        return bookingStep(text || { DATE_TODAY: 'วันนี้', DATE_TOMORROW: 'พรุ่งนี้', DATE_ANY: 'ให้แอดมินเสนอวัน' }[payload] || payload);
      }

      s.misses = 0;
      switch (payload) {
        case 'GET_STARTED':
        case 'MENU':
          s.step = 'idle';
          s.booking = {};
          s.ctx = null;
          welcome(say, !!(s.source && s.source.adId) && payload === 'GET_STARTED');
          return out;
        case 'CANCEL':
          s.step = 'idle';
          s.booking = {};
          s.ctx = null;
          say('ยกเลิกเรียบร้อยครับ มีอะไรให้ช่วยอีกไหมครับ 🙂', MAIN_QR);
          return out;
        case 'HUMAN':
          handoff('customer_request');
          return out;
        case 'QUICK':
        case 'SPECIAL':
        case 'CUSTOM':
          s.step = 'idle';
          showCategory(say, payload);
          return out;
        case 'BOOK':
          startBooking(null);
          return out;
        case 'BOOK_QUICK':
        case 'BOOK_SPECIAL':
        case 'BOOK_CUSTOM':
          startBooking(payload.slice(5));
          return out;
        case 'PRICE':
          askPrice(null, null);
          return out;
        case 'PRICE_QUICK':
        case 'PRICE_SPECIAL':
        case 'PRICE_CUSTOM':
          askPrice(payload.slice(6), null);
          return out;
        case 'LOCATION':
        case 'HOURS':
          s.step = 'idle';
          showLocation(say);
          return out;
        default:
          // payload ไม่รู้จัก (เช่นจากเทมเพลตโฆษณา) → ถ้ามีข้อความก็ตีความจากข้อความแทน
          if (!text) {
            welcome(say, false);
            return out;
          }
      }
    }

    // ── 3) รูป/ไฟล์แนบ ──
    if (ev.type === 'attachment') {
      if (s.step.startsWith('b_')) {
        say('ได้รับไฟล์แล้วครับ 📎 รบกวนตอบเป็นข้อความเพื่อทำรายการจองต่อนะครับ');
        return bookingStep(null);
      }
      say('ได้รับรูป/ไฟล์แล้วครับ 📸');
      handoff('attachment', { lead: { kind: 'attachment', context: s.ctx } });
      return out;
    }

    if (!norm) return out;

    // ── 4) อยู่ระหว่างจองคิว / รอข้อมูลประเมินราคา ──
    if (s.step.startsWith('b_')) return bookingStep(text);
    if (s.step === 'price_wait') {
      out.actions.push({ type: 'lead', kind: 'price', context: s.ctx, text, source: s.source });
      say('ได้รับข้อมูลแล้วครับ 🙏');
      handoff('price_quote', { lead: { kind: 'price', context: s.ctx, text } });
      return out;
    }

    // ── 5) ตีความข้อความอิสระ ──
    const wantsPrice = hasAny(norm, KW.price);
    const svc = findService(norm);

    if (hasAny(norm, KW.booking)) {
      startBooking(svc ? svc.cat : null);
      if (svc) s.booking.service = svc.name + ' (' + catLabel(svc.cat) + ')';
      return out;
    }
    if (hasAny(norm, KW.location)) return (showLocation(say), out);
    if (svc) {
      s.misses = 0;
      showService(svc, wantsPrice);
      return out;
    }
    if (hasAny(norm, KW.hours)) {
      say('🕘 ' + SHOP.hoursText + '\nQuick Service ไม่ต้องนัด เข้ามารอรับได้เลยครับ', AFTER_QR);
      return out;
    }
    if (hasAny(norm, KW.warranty)) {
      say('🛡 งานซ่อมเชิงลึกรับประกัน 3–6 เดือนตามประเภทงาน และรับประกันอะไหล่ทุกชิ้นครับ', AFTER_QR);
      return out;
    }
    if (hasAny(norm, KW.pickup)) {
      say('🚚 มีบริการรับ–ส่งรถในพื้นที่นครสวรรค์สำหรับงานซ่อมใหญ่ครับ\nแจ้งตำแหน่งและอาการรถ แอดมินจะประสานให้ครับ', [
        qr('👤 คุยกับแอดมิน', 'HUMAN'),
        qr('🏠 เมนูหลัก', 'MENU'),
      ]);
      return out;
    }
    for (const cat of ['CUSTOM', 'QUICK', 'SPECIAL']) {
      if (hasAny(norm, KW[cat])) {
        if (wantsPrice) askPrice(cat, null);
        else showCategory(say, cat);
        return out;
      }
    }
    if (wantsPrice) return (askPrice(null, null), out);
    if (hasAny(norm, KW.brands)) {
      say('รับซ่อม–แต่งมอเตอร์ไซค์ทุกยี่ห้อครับ 🏍 ทั้งรถบ้านและรถสปอร์ต', MAIN_QR);
      return out;
    }
    if (hasAny(norm, KW.greet)) return (welcome(say, false), out);
    if (hasAny(norm, KW.thanks)) {
      say('ยินดีครับ 🙏 มีอะไรสอบถามเพิ่มเติมพิมพ์มาได้เลยครับ', [qr('🏠 เมนูหลัก', 'MENU')]);
      return out;
    }

    // ไม่เข้าใจ: ครั้งแรกแนะนำเมนู ครั้งที่สองส่งต่อแอดมิน
    s.misses += 1;
    if (s.misses >= 2) {
      handoff('not_understood', { lead: { kind: 'question', text } });
      return out;
    }
    say('ขออภัยครับ บอทยังไม่เข้าใจคำถามนี้ 🙏\nลองเลือกหัวข้อด้านล่าง หรือกด "คุยกับแอดมิน" ได้เลยครับ', MAIN_QR);
    return out;

    // ───────── ขั้นตอนจองคิว ─────────
    function bookingStep(answer) {
      const a = answer ? String(answer).trim().slice(0, 300) : '';
      switch (s.step) {
        case 'b_service':
          if (!a) return startBooking(null), out;
          s.booking.service = a;
          s.step = 'b_bike';
          say('รถรุ่นอะไร และมีอาการ/ต้องการทำอะไรครับ? (เช่น "Click 125i เปลี่ยนน้ำมันเครื่อง")');
          return out;
        case 'b_bike':
          if (!a) return say('รถรุ่นอะไร และต้องการทำอะไรครับ?'), out;
          s.booking.bike = a;
          s.step = 'b_date';
          say('สะดวกเข้าร้านวันไหน ประมาณกี่โมงครับ? 🕘 (' + SHOP.hoursText + ')', [
            qr('วันนี้', 'DATE_TODAY'),
            qr('พรุ่งนี้', 'DATE_TOMORROW'),
            qr('ให้แอดมินเสนอวัน', 'DATE_ANY'),
          ]);
          return out;
        case 'b_date':
          if (!a) return say('สะดวกเข้าร้านวันไหน ประมาณกี่โมงครับ?'), out;
          s.booking.date = a;
          s.step = 'b_name';
          say('ขอชื่อผู้ติดต่อด้วยครับ 🙂');
          return out;
        case 'b_name':
          if (!a) return say('ขอชื่อผู้ติดต่อด้วยครับ 🙂'), out;
          s.booking.name = a.slice(0, 60);
          s.step = 'b_phone';
          say('ขอเบอร์โทรสำหรับยืนยันคิวครับ 📞');
          return out;
        case 'b_phone': {
          const phone = normalizePhone(a);
          if (!phone) {
            say('เบอร์โทรดูไม่ถูกต้องครับ รบกวนพิมพ์ใหม่ เช่น 0812345678 (หรือพิมพ์ "ยกเลิก")');
            return out;
          }
          s.booking.phone = phone;
          s.step = 'b_confirm';
          const b = s.booking;
          say(
            '📝 สรุปการจองคิว\n• บริการ: ' + (b.service || '-') + '\n• รถ/งาน: ' + b.bike + '\n• วันเวลา: ' + b.date +
              '\n• ชื่อ: ' + b.name + '\n• โทร: ' + b.phone + '\n\nถูกต้องไหมครับ?',
            [qr('✅ ยืนยัน', 'CONFIRM_YES'), qr('✏️ แก้ไข', 'CONFIRM_EDIT'), qr('❌ ยกเลิก', 'CANCEL')]
          );
          return out;
        }
        case 'b_confirm':
          say('กด "✅ ยืนยัน" เพื่อส่งการจอง หรือ "✏️ แก้ไข" เพื่อกรอกใหม่ครับ', [
            qr('✅ ยืนยัน', 'CONFIRM_YES'),
            qr('✏️ แก้ไข', 'CONFIRM_EDIT'),
            qr('❌ ยกเลิก', 'CANCEL'),
          ]);
          return out;
        default:
          s.step = 'idle';
          return out;
      }
    }
  }

  return { handle, newState, normalizePhone, isOpen, SHOP, CATEGORIES, SERVICES, MAIN_QR };
});
