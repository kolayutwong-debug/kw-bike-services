# บอทตอบแชท Facebook Ads – KW Bike Shop

บอทตอบ Messenger อัตโนมัติ สำหรับลูกค้าที่ทักมาจาก **โฆษณา Click-to-Messenger** (ปุ่ม "ส่งข้อความ")
ใช้ข้อมูลบริการ เวลา และช่องทางติดต่อจากหน้าเว็บ `kw-bike-services.html`

## บอททำอะไรได้บ้าง

| ลูกค้าทำอะไร | บอทตอบอย่างไร |
|---|---|
| กดโฆษณาที่ตั้ง `ref` ไว้ | เปิดเมนูที่ตรงกับโฆษณานั้นทันที (`QUICK`, `SPECIAL`, `CUSTOM`, `BOOK`, `PRICE`) |
| กดโฆษณาที่ไม่มี ref / ทักครั้งแรก | ข้อความต้อนรับ + ปุ่มเมนู 7 ปุ่ม |
| ถามบริการ เช่น "เปลี่ยนยาง", "โช้ครั่ว", "ทำสี" | บอกรายละเอียดและเวลาที่ใช้ (27 บริการ จากหน้าเว็บ) |
| ถามราคา | ขอรุ่นรถ/รูปอาการ แล้วส่งต่อให้แอดมินประเมินราคา (บันทึกเป็นลีด) |
| อยากจองคิว | ถามบริการ → รุ่นรถ/งาน → วันเวลา → ชื่อ → เบอร์ (ตรวจรูปแบบเบอร์) → สรุปให้ยืนยัน |
| ถามที่อยู่ / เวลาเปิด / รับประกัน / รับส่งรถ | ตอบตามข้อมูลร้าน |
| ส่งรูป, พิมพ์ "แอดมิน", หรือบอทไม่เข้าใจ 2 ครั้งติด | ส่งต่อแอดมิน แจ้งเวลาทำการ (ถ้านอกเวลาจะบอกลูกค้า) |
| แอดมินพิมพ์ตอบเองใน Inbox | บอทหยุดตอบแชตนั้น 12 ชม. อัตโนมัติ (ลูกค้าพิมพ์ "เมนู" เพื่อเรียกบอทกลับ) |

ทุกการจองและลีดจะบันทึกพร้อม **ad_id และ ref ของโฆษณา** ที่พาลูกค้ามา เพื่อดูว่าโฆษณาไหนได้ลูกค้าจริง

> บอทไม่ได้บอกราคาเอง เพราะหน้าเว็บยังไม่มีราคา ถ้าอยากให้บอกราคาเริ่มต้น เพิ่มได้ใน `flows.js`

## ไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `flows.js` | ข้อความและลำดับการคุยทั้งหมด **แก้ข้อมูลร้านที่ `SHOP` ด้านบน** (เบอร์, LINE, ลิงก์แผนที่) |
| `server.js` | Webhook ที่รับข้อความจาก Facebook แล้วตอบกลับ (Node.js 18+ ไม่ต้องลงแพ็กเกจเพิ่ม) |
| `setup-profile.js` | ตั้งปุ่มเริ่มต้น ข้อความต้อนรับ คำถามแนะนำ และเมนูถาวรของเพจ |
| `simulator.html` | เปิดในเบราว์เซอร์เพื่อลองคุยกับบอท โดยไม่ต้องต่อ Facebook |
| `flows.test.js` | ชุดทดสอบ (`npm test`) |

## ลองก่อนใช้จริง

เปิดไฟล์ `simulator.html` ในเบราว์เซอร์ (ไฟล์ต้องอยู่โฟลเดอร์เดียวกับ `flows.js`) แล้วกดปุ่ม "จำลองการคลิกโฆษณา"

## ติดตั้งใช้งานจริง

### 1. สร้างแอปใน Meta for Developers
1. ไปที่ developers.facebook.com → **Create App** → เลือก use case **"Engage with customers on Messenger from Meta"**
2. ในหน้า Messenger API Settings → **Generate access token** ของเพจ KW Bike Shop → ได้ `PAGE_ACCESS_TOKEN`
3. App settings → Basic → คัดลอก **App Secret** → `APP_SECRET`

### 2. รันเซิร์ฟเวอร์
ต้องมีเซิร์ฟเวอร์ที่เข้าถึงจากอินเทอร์เน็ตได้ด้วย HTTPS (เช่น Render, Railway, Fly.io, VPS)

```bash
cp .env.example .env      # แล้วกรอก PAGE_ACCESS_TOKEN, VERIFY_TOKEN, APP_SECRET
npm test                  # ตรวจว่าทุกอย่างผ่าน
npm start                 # เริ่มบอท (พอร์ต 3000)
```

ทดสอบบนเครื่องตัวเองได้ด้วย `ngrok http 3000` หรือ `cloudflared tunnel --url http://localhost:3000`

### 3. เชื่อม Webhook
ใน Messenger API Settings → **Configure webhooks**
- Callback URL: `https://<โดเมนของคุณ>/webhook`
- Verify token: ค่าเดียวกับ `VERIFY_TOKEN`
- Subscribe เพจ แล้วติ๊ก fields: **messages, messaging_postbacks, messaging_referrals, message_echoes**
  (`message_echoes` จำเป็น เพื่อให้บอทรู้ว่าแอดมินตอบเองแล้วจะได้หยุด)

### 4. ตั้งค่าหน้าแชต
```bash
npm run setup-profile
```

### 5. ขออนุมัติแอป (App Review)
ระหว่างพัฒนา บอทตอบได้เฉพาะคนที่มีบทบาทในแอป ถ้าจะใช้กับลูกค้าจริงต้องขอสิทธิ์
**pages_messaging** ผ่าน App Review และเปลี่ยนแอปเป็นโหมด Live

### 6. ปิดข้อความตอบกลับอัตโนมัติเดิม
ใน Meta Business Suite → Inbox → Automations ให้ปิด "ข้อความทันที" และ "คำถามที่พบบ่อย" ที่ซ้ำกับบอท ไม่อย่างนั้นลูกค้าจะได้คำตอบสองชุด

## ตั้งค่าโฆษณาให้ส่งลูกค้าเข้าเมนูที่ตรง

ใน Ads Manager → สร้างโฆษณา จุดหมาย **Messenger** → ส่วน **Message template**

**วิธีที่ 1 – ใช้ ref (แนะนำ):** ในเทมเพลตเลือกแบบ **JSON** แล้ววาง เช่น โฆษณาแต่งรถ:

```json
{
  "message": {
    "text": "สวัสดีครับ สนใจแต่งรถแบบไหน เลือกได้เลยครับ 👇",
    "quick_replies": [
      { "content_type": "text", "title": "🎨 ดูบริการแต่งรถ", "payload": "CUSTOM" },
      { "content_type": "text", "title": "💰 ขอราคา", "payload": "PRICE_CUSTOM" },
      { "content_type": "text", "title": "📅 จองคิว", "payload": "BOOK_CUSTOM" }
    ]
  }
}
```

payload ที่บอทรู้จัก: `MENU`, `QUICK`, `SPECIAL`, `CUSTOM`, `BOOK`, `BOOK_QUICK`, `BOOK_SPECIAL`, `BOOK_CUSTOM`,
`PRICE`, `PRICE_QUICK`, `PRICE_SPECIAL`, `PRICE_CUSTOM`, `LOCATION`, `HUMAN`

**วิธีที่ 2 – เทมเพลตคำถามแบบปกติ:** ตั้งคำถามให้มีคำที่บอทเข้าใจ เช่น
"อยากจองคิว", "ขอราคาแต่งรถ", "ร้านอยู่ไหน", "สนใจเปลี่ยนยาง" (ลูกค้ากดแล้วจะส่งเป็นข้อความ บอทจะตอบต่อให้)

แนะนำ 3 ชุดโฆษณาตามหน้าเว็บ:

| ชุดโฆษณา | payload ปุ่มแรก | ใช้กับ |
|---|---|---|
| งานด่วน รอรับได้ | `QUICK` | ยาง น้ำมันเครื่อง ผ้าเบรก |
| ซ่อมเชิงลึก | `SPECIAL` | ซ่อมเครื่อง เบรก ไฟฟ้า โช้ค |
| แต่งรถ | `CUSTOM` | ทำสี สติกเกอร์ ท่อ LED |

## ดูการจองและลีด

- `data/bookings.jsonl` – การจองคิวที่ลูกค้ายืนยันแล้ว
- `data/leads.jsonl` – ลีดขอราคา และแชตที่ส่งต่อแอดมิน
- ตั้ง `NOTIFY_WEBHOOK_URL` เพื่อส่งข้อมูลเดียวกันไปที่อื่น เช่น Google Apps Script ที่เขียนลง Google Sheets

ตัวอย่าง Apps Script (Deploy เป็น Web app แล้วนำ URL มาใส่):

```js
function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  const b = d.booking || {};
  SpreadsheetApp.getActive().getSheets()[0].appendRow([
    d.at, d.type, b.name || '', b.phone || '', b.bike || d.text || '', b.date || '',
    b.service || d.context || '', JSON.stringify((b.source || d.source) || {})
  ]);
  return ContentService.createTextOutput('ok');
}
```

## ข้อควรรู้

- Messenger ให้ตอบลูกค้าได้ภายใน **24 ชั่วโมง** หลังข้อความล่าสุดของลูกค้า บอทตอบทันทีจึงไม่ติดเงื่อนไขนี้
- สถานะการคุยเก็บใน `data/state.json` ถ้าโฮสต์ล้างดิสก์ทุกครั้งที่ deploy ลูกค้าที่คุยค้างจะเริ่มใหม่ (ไม่กระทบการใช้งาน)
- ห้าม commit ไฟล์ `.env` (มีอยู่ใน `.gitignore` แล้ว)
