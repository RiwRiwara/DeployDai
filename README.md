# DeployDai (ดีพลอยได้)

โค้ดในเครื่อง → เว็บจริงบนเน็ต ใน 3 สเต็ป — คราวนี้เป็น**เครื่องมือจริง**
ไม่ใช่แค่คู่มือ: สแกนโปรเจคของคุณจริง ๆ แล้วรันคำสั่งให้เลยทีละปุ่ม

**Zero dependency** — มีแค่ Node (≥18) ก็รันได้ ไม่ต้อง `npm install` อะไรทั้งนั้น
ใช้ได้ทั้ง macOS และ Windows

## ใช้ยังไง (โหมดเครื่องมือ)

```bash
git clone https://github.com/RiwRiwara/DeployDai.git

cd โปรเจคของคุณ
node ../DeployDai/deploydai.js
# หรือชี้โฟลเดอร์ตรง ๆ:
node DeployDai/deploydai.js --dir /path/to/my-project
```

เบราว์เซอร์จะเปิด `http://127.0.0.1:3625` เอง แล้วเครื่องมือจะ:

1. **สแกนจริง** — git/gh ติดตั้งยัง, เป็น repo ยัง, commit ครบยัง, มี remote ยัง,
   push แล้วยัง, framework อะไร (Vite/Next/static), ใช้ pnpm/npm/yarn,
   `.env` หรือ `node_modules` เสี่ยงหลุดไหม
2. **พาไปทีละข้อ** — ข้อที่เสร็จแล้วขีดฆ่า ข้อปัจจุบันขึ้น "ตอนนี้" ทำเสร็จ
   ระบบสแกนซ้ำแล้วเลื่อนให้เอง
3. **กดปุ่มรันให้เลย** สำหรับคนไม่ถนัด terminal (สร้าง .gitignore, git init,
   commit, เชื่อม remote, push — ถ้ามี GitHub CLI ที่ล็อกอินแล้ว สร้าง repo +
   push จบในคลิกเดียวด้วย `gh repo create`) — หรือ**กด copy คำสั่งไปรันเอง**
   สำหรับคนถนัด ทุกปุ่มมีคำสั่งเทียบให้ดูเสมอ
4. จบด้วย**ตัวเช็คสุขภาพ repo** (คะแนน /100) และ**คู่มือ Cloudflare Pages**
   ที่ค่า config ถูกเติมตามโปรเจคของคุณแล้ว

## ความปลอดภัย

- server ฟังเฉพาะ `127.0.0.1` — เครื่องอื่นในวง LAN มองไม่เห็น
- ทำงานเฉพาะโฟลเดอร์ที่ระบุตอนรัน เท่านั้น
- คำสั่งที่รันได้มีเฉพาะใน whitelist (เขียน .gitignore, git init/commit/remote/push,
  gh repo create) — ไม่มีช่องรันคำสั่งอิสระ และทุกอย่างต้องกดปุ่มเองทุกครั้ง
- โค้ดทั้งหมดมี 2 ไฟล์ (`deploydai.js` + `ui.html`) อ่านตรวจได้จบในกาแฟแก้วเดียว

## โหมดคู่มือ (ไม่ต้องรันอะไร)

เปิดไฟล์ `ui.html` ตรง ๆ หรือ deploy เป็นเว็บ static ก็ได้ — เมื่อไม่มี backend
มันกลายเป็นคู่มือ interactive: เลือกชนิดโปรเจค + ถนัด terminal ไหม แล้วได้ checklist
พร้อมคำสั่ง copy ได้ และตัวเช็ค repo ยังใช้ได้ (เบราว์เซอร์คุยกับ GitHub API ตรง)

Deploy เป็นเว็บ: copy `ui.html` เป็น `index.html` แล้วชี้ Cloudflare Pages ที่โฟลเดอร์นี้
(ไม่ต้อง build)

## Design

Monochrome ตาม AI วันละเจค Brand CI — Ink #111111 บน Paper #FAFAF7
