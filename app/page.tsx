'use client';

import { useEffect, useState } from 'react';

type TabKey = '3d' | 'bom' | 'stl' | 'sim' | 'wire';

const BOM: [string, string, string, string, string][] = [
  ['ไฟฟ้า', 'ESP32-WROOM-32 DevKit + สาย USB Data', '30/38 pin (CP2102 หรือ CH340) ใช้สายส่งข้อมูลได้', '1 ชุด', '50 – 190 บ.'],
  ['ไฟฟ้า', 'ไดรเวอร์มอเตอร์ TMC2209 (หรือ A4988)', 'แนะนำ TMC2209 (เงียบ/นิ่งสุด) พร้อมซิงค์ระบายความร้อน', '1 ตัว', '70 – 180 บ.'],
  ['ไฟฟ้า', 'มอเตอร์ NEMA 17', '4 สาย Bipolar, แกน Ø5 mm, 1.8°/step (17HS4401 หรือ 17HS4023)', '1 ตัว', '100 – 250 บ.'],
  ['ไฟฟ้า', 'Adapter 12V 2A + หัวแปลง DC Female', 'หัว DC 5.5×2.1 mm (ถ้าอยากได้ >50 cm/s ใช้ 24V 2A)', '1 ชุด', '70 – 140 บ.'],
  ['ไฟฟ้า', 'Breadboard + สายจัมเปอร์ + C 100µF 25V', 'Capacitor คร่อม VMOT-GND (24V ใช้รุ่น 35V/50V)', '1 ชุด', '30 – 85 บ.'],
  ['กลไก', 'ลูกปืน 608ZZ', 'ขนาดมาตรฐาน 8×22×7 mm (ใช้จริง 17 ตัว: 4 มุม×4 + พูลเลย์ 1)', '1 แพ็ก (20 ตัว)', '160 – 400 บ.'],
  ['กลไก', 'สายพาน GT2 (Open-ended)', 'หน้ากว้าง 6 mm', '2 เมตร', '40 – 100 บ.'],
  ['กลไก', 'พูลเลย์ GT2 20T', 'รูแกน 5 mm สำหรับสายพาน 6 mm + สกรูหนอน', '1 ตัว', '20 – 50 บ.'],
  ['กระดาน/ชอล์ก', 'กระดานดำกรอบไม้', 'ขนาด 60 × 40 cm', '1 แผ่น', '100 – 130 บ.'],
  ['กระดาน/ชอล์ก', 'ไม้บรรทัดเหล็ก 30 cm (12 นิ้ว)', 'กว้างไม่เกิน 31 mm, หนา ~1 mm', '1 อัน', '20 – 45 บ.'],
  ['กระดาน/ชอล์ก', 'ชอล์กขาว Robin No.888 (ไร้ฝุ่น)', 'แท่งกลม Ø9.0 mm × ~76 mm (กล่อง 60 แท่ง)', '1 กล่อง', '24 – 35 บ.'],
  ['กระดาน/ชอล์ก', 'C-Clamp ตัวเล็ก 2–3 นิ้ว', 'หนีบฐานเสาไม้บรรทัดกับโต๊ะ (ไม่ต้องเจาะโต๊ะ)', '1 – 2 ตัว', '30 – 60 บ.'],
  ['ฐาน (แนะนำ)', 'แผ่นไม้อัดฐาน ~95 × 55 cm', 'หนา 12–15 mm ยึดราง+เสาให้ยกย้ายทั้งชุดได้', '1 แผ่น', '120 – 250 บ.'],
  ['น็อต/วัสดุ', 'น็อต M3 × 14–16 mm', 'ยึดมอเตอร์ NEMA 17 (4 ตัว)', '10 ตัว', '10 – 20 บ.'],
  ['น็อต/วัสดุ', 'น็อต M4 × 16 mm', 'จุดหมุน + ล็อกมุมสเกล (ไขเข้าตัวเมียในปลอกชอล์ก)', '6 ตัว', '10 – 20 บ.'],
  ['น็อต/วัสดุ', 'น็อต M4 × 20 mm', 'ประกับไม้บรรทัด (8) + บีบชอล์ก (1) + หนีบสายพาน (1)', '20 ตัว', '20 – 40 บ.'],
  ['น็อต/วัสดุ', 'น็อต M4 × 40 mm (หรือ 45 mm)', 'สกรูตั้งตึงสายพาน (1) + ล็อกแคร่แกน Z (1)', '4 ตัว', '10 – 20 บ.'],
  ['น็อต/วัสดุ', 'ตัวเมีย M4 + แหวนรอง M4', 'ใส่ช่อง Captive Nut, ประกับไม้บรรทัด, ตัวตั้งตึง', '20 ชุด', '25 – 45 บ.'],
  ['น็อต/วัสดุ', 'น็อตหางปลา M4 (Wing Nut)', 'บิดมือเปล่า: บีบชอล์ก (1) + ล็อกแกน Z (1)', '4 ตัว', '15 – 30 บ.'],
  ['น็อต/วัสดุ', 'สกรูเกลียวปล่อย #6/#8 ยาว 16 mm', 'ยึดสไลเดอร์ใต้กระดาน + ยึดรางลงไม้ฐาน', '1 กล่อง (50 ตัว)', '20 – 40 บ.'],
  ['น็อต/วัสดุ', 'เส้นพลาสติก PLA หรือ PETG (1 kg)', 'พิมพ์ครบ 13 แบบ (ใช้จริง ~690–820 g = 1 ม้วนพอ)', '1 ม้วน', '230 – 380 บ.'],
  ['เครื่องมือวัด', 'มัลติมิเตอร์ + ตาชั่งดิจิทัล 0.1 g', 'ไล่สายมอเตอร์, ตั้ง Vref, และวัดแรงกดชอล์ก F_N', '1 ชุด', 'มีแล้ว / ~200 บ.'],
];

const STLS: [string, string, string, string, string][] = [
  ['รางเลื่อน', 'rail_segment_240mm.stl', '6 ชิ้น (หรือ 8)', '250.0 × 74.0 × 22.0', 'ราง V-rail สันต่อเนื่อง + ข้อต่อหางเหยี่ยวคู่แนบพื้น (เปิด Brim 5mm)'],
  ['รางเลื่อน', 'motor_mount_nema17.stl', '1 ชิ้น', '66.0 × 246.0 × 50.0', 'แท่นหัวรางเดือยหางเหยี่ยวคู่ + เบ้า NEMA 17 (เปิด Brim 5mm)'],
  ['รางเลื่อน', 'idler_mount_608zz.stl', '1 ชิ้น', '68.0 × 246.0 × 34.0', 'แท่นท้ายรางเบ้าหางเหยี่ยว + รางไกด์ตั้งตึงสายพาน (เปิด Brim 5mm)'],
  ['รางเลื่อน', 'idler_tensioner_block.stl', '1 ชิ้น', '34.0 × 26.0 × 25.8', 'บล็อกเลื่อนตั้งตึงสายพาน (ดึง 16 mm) + ช่องหย่อนตัวเมีย M4'],
  ['รางเลื่อน', 'idler_pin_608zz.stl', '1 ชิ้น', '7.8 × 7.8 × 25.6', 'แกนลูกปืน 608ZZ ท้ายราง (พิมพ์ตั้ง + Brim 5mm)'],
  ['ตัวเลื่อน', 'slider_block_608zz.stl', '4 ชิ้น', '80.0 × 64.0 × 27.0', 'ตัวเลื่อน 4 มุม (คว่ำพิมพ์ราบ Z=0) + 4× M4 ยึดใต้กระดาน'],
  ['ตัวเลื่อน', 'slider_pin_608zz.stl', '16 ชิ้น', '11.5 × 11.5 × 17.0', 'แกนลูกปืน 608ZZ มีหัวแป้น (พิมพ์ตั้ง + Brim 5mm)'],
  ['ตัวเลื่อน', 'belt_clamp_center.stl', '1 ชิ้น', '50.0 × 40.0 × 23.0', 'ตัวหนีบสายพานกลาง (คว่ำพิมพ์ราบ) + รูน็อตบีบ M4 แนวนอน'],
  ['จับชอล์ก', 'ruler_end_protractor.stl', '1 ชิ้น', '94.0 × 64.0 × 34.0', 'สเกลครึ่งวงกลมบน 2 ทาง เลขนูน 15–90–15 (Layer 0.16 mm + Arachne)'],
  ['จับชอล์ก', 'chalk_sleeve_blind.stl', '1 ชิ้น', '20.0 × 36.5 × 56.0', 'ปลอกชอล์กปิดท้าย Ø9.6 mm + ช่องเสียบตัวเมีย M4 (Layer 0.16 mm)'],
  ['จับชอล์ก', 'ruler_clamp_cap.stl', '2 ชิ้น', '49.0 × 28.0 × 6.0', 'แผ่นประกับหนีบไม้บรรทัดเหล็กหัว-ท้าย'],
  ['จับชอล์ก', 'ruler_stand_pillar.stl', '1 ชิ้น', '64.0 × 64.0 × 180.0', 'เสาตั้งโต๊ะนอกกระดาน ร่องสล็อตแกน Z (เปิด Brim 5mm)'],
  ['จับชอล์ก', 'ruler_stand_carriage.stl', '1 ชิ้น', '49.0 × 60.5 × 26.0', 'แคร่เลื่อนปรับแกน Z บนเสา (คว่ำพิมพ์ราบ Z=0)'],
];

const STORE_KEY = 'iypt8_bom_checks_v1';

export default function HomePage() {
  const [tab, setTab] = useState<TabKey>('3d');
  const [checks, setChecks] = useState<Record<number, boolean>>({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORE_KEY);
      if (saved) setChecks(JSON.parse(saved));
    } catch {}
  }, []);

  const toggleBom = (idx: number, val: boolean) => {
    const next = { ...checks, [idx]: val };
    setChecks(next);
    try { localStorage.setItem(STORE_KEY, JSON.stringify(next)); } catch {}
  };

  const resetBom = () => {
    setChecks({});
    try { localStorage.setItem(STORE_KEY, '{}'); } catch {}
  };

  const doneCount = BOM.filter((_, i) => !!checks[i]).length;

  return (
    <div className="wrap">
      <header className="header">
        <div>
          <h1>IYPT 2027 / TYPT 2570 — ข้อ 8: Dotted Line Trick</h1>
          <p>Next.js App · รางเลื่อนกระดานดำมอเตอร์ &amp; ชุดจับชอล์กไม้บรรทัดเหล็กปรับองศา 2 ทาง</p>
        </div>
        <nav className="nav">
          {([
            ['3d', 'โมเดล 3D'],
            ['bom', 'รายการอุปกรณ์ (BOM)'],
            ['stl', 'สเปกพิมพ์ 3D (13 ชิ้น)'],
            ['sim', 'แบบจำลองฟิสิกส์'],
            ['wire', 'ต่อสายไฟ & ESP32'],
          ] as [TabKey, string][]).map(([k, label]) => (
            <button
              key={k}
              className={`tab-btn ${tab === k ? 'active' : ''}`}
              onClick={() => setTab(k)}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {tab === '3d' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>
              โมเดล 3D WebGL ครบทั้งระบบ (หมุน ซูม ปรับมุมชอล์ก 15°–165° และดูระเบิดชิ้นส่วนได้)
            </span>
            <a className="dl-btn" href="/rail_3d_viewer.html" target="_blank" rel="noreferrer">เปิดเต็มจอ (New Tab)</a>
          </div>
          <iframe className="embed" src="/rail_3d_viewer.html" title="3D Assembly Viewer" />
        </section>
      )}

      {tab === 'bom' && (
        <section className="card">
          <div className="toolbar">
            <div>
              <h2 style={{ margin: 0 }}>รายการอุปกรณ์ทั้งหมด (BOM) — เช็กลิสต์เตรียมซื้อ</h2>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                ติ๊กช่องด้านซ้ายเพื่อบันทึกสถานะของที่ซื้อแล้ว (บันทึกอัตโนมัติในเบราว์เซอร์) · งบรวม ~1,150 – 2,400 บาท
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span className="badge ok">เตรียมแล้ว {doneCount} / {BOM.length}</span>
              <button className="tab-btn" style={{ padding: '5px 10px', fontSize: 12 }} onClick={resetBom}>ล้างติ๊ก</button>
            </div>
          </div>
          <div className="scroll-x">
            <table>
              <thead>
                <tr>
                  <th style={{ width: 40 }}>มีแล้ว</th>
                  <th>หมวด</th>
                  <th>รายการอุปกรณ์</th>
                  <th>สเปกที่ต้องเช็ก</th>
                  <th style={{ width: 95 }}>จำนวน</th>
                  <th style={{ width: 120 }}>ราคาประมาณ</th>
                </tr>
              </thead>
              <tbody>
                {BOM.map((item, idx) => (
                  <tr key={idx} className={checks[idx] ? 'done' : ''}>
                    <td>
                      <input
                        className="chk"
                        type="checkbox"
                        checked={!!checks[idx]}
                        onChange={(e) => toggleBom(idx, e.target.checked)}
                      />
                    </td>
                    <td><span className="badge" style={{ fontSize: 11 }}>{item[0]}</span></td>
                    <td><b>{item[1]}</b></td>
                    <td style={{ color: 'var(--muted)' }}>{item[2]}</td>
                    <td>{item[3]}</td>
                    <td style={{ fontFamily: 'monospace' }}>{item[4]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'stl' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="grid2">
            <div className="tip-box">
              <b>ตั้งค่า Slicer (Creality K2 · 260×260×260 mm):</b><br />
              • วัสดุ: <code>PLA</code> หรือ <code>PETG</code> (ใช้เส้น <b>1 ม้วน 1 kg</b> พอ — คำนวณจริง ~690–820 g)<br />
              • <code>Wall Loops: 4</code> · <code>Infill: 25–30% Gyroid</code> · <code>Arachne: ON</code><br />
              • <code>Layer Height: 0.20 mm</code> (ใช้ <code>0.16 mm</code> สำหรับหัวสเกล &amp; ปลอกชอล์ก)<br />
              • <b>Support: ปิด (Off) ทุกชิ้น 100%</b> · <b>ห้ามกด Auto-Orient</b> (เปิด Brim 5 mm เฉพาะชิ้นยาว/สูง)
            </div>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>ไฟล์โค้ด &amp; ตารางบันทึกผล</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                <a className="dl-btn" href="/iypt8_esp32_controller.ino" download="iypt8_esp32_controller.ino">ดาวน์โหลดโค้ด ESP32 (.ino)</a>
                <a className="dl-btn" href="/experiment_log_template.csv" download="experiment_log_template.csv">ตารางบันทึกผล Excel (.csv)</a>
              </div>
              <p style={{ fontSize: 12, color: 'var(--muted)', margin: '10px 0 0' }}>
                แนะนำ: พิมพ์ทดสอบฟิตแค่ <code>chalk_sleeve_blind.stl</code> + <code>slider_block_608zz.stl</code> + <code>slider_pin_608zz.stl</code> 1 ชุดก่อน แล้วค่อยพิมพ์ราง 6 ท่อนทีเดียว
              </p>
            </div>
          </div>

          <div className="card">
            <h2>รายการไฟล์ STL พร้อมพิมพ์ทั้ง 13 แบบ (0 Support)</h2>
            <div className="scroll-x">
              <table>
                <thead>
                  <tr><th>กลุ่ม</th><th>ไฟล์ STL</th><th>จำนวนพิมพ์</th><th>ขนาดพิมพ์ (mm)</th><th>รายละเอียด &amp; หน้าที่</th><th style={{ width: 110 }}>ดาวน์โหลด</th></tr>
                </thead>
                <tbody>
                  {STLS.map((s, i) => (
                    <tr key={i}>
                      <td><span className="badge" style={{ fontSize: 11 }}>{s[0]}</span></td>
                      <td><code>{s[1]}</code></td>
                      <td><b>{s[2]}</b></td>
                      <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{s[3]}</td>
                      <td style={{ color: 'var(--muted)' }}>{s[4]}</td>
                      <td><a className="dl-btn" href={`/${s[1]}`} download={s[1]}>ดาวน์โหลด</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {tab === 'sim' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>
              แบบจำลองฟิสิกส์ 2-DOF Sprag-Slip / Bounce (ทำนายความถี่เคาะ f และระยะจุด λ = v/f)
            </span>
            <a className="dl-btn" href="/iypt8_physics_sim.html" target="_blank" rel="noreferrer">เปิดเต็มจอ (New Tab)</a>
          </div>
          <iframe className="embed" src="/iypt8_physics_sim.html" title="Physics Simulator" />
        </section>
      )}

      {tab === 'wire' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="warn-box">
            <b>กฎเหล็กกันบอร์ดไหม้:</b>
            1) ใช้ <code>ESP32 3V3</code> ต่อเข้า <code>VIO</code> เท่านั้น (<b>ห้ามต่อ 5V</b>) ·
            2) <b>ห้ามถอด/เสียบสายมอเตอร์ขณะเสียบไฟ 12V</b> ·
            3) ใส่ Capacitor <code>100µF 25V</code> คร่อม <code>VMOT–GND</code> ให้ถูกขั้ว ·
            4) ถ้าใช้ <b>A4988</b> ต้องจัมป์ <code>RST ↔ SLP</code> และต่อ <code>MS1, MS2, MS3 → 3V3</code>
          </div>
          <div className="grid2">
            <div className="card">
              <h2>ตารางต่อสาย ESP32 → TMC2209 / A4988</h2>
              <table>
                <thead><tr><th>ขาไดรเวอร์</th><th>TMC2209 (แนะนำ)</th><th>A4988</th></tr></thead>
                <tbody>
                  <tr><td><code>VIO / VDD</code></td><td><code>ESP32 3V3</code></td><td><code>ESP32 3V3</code></td></tr>
                  <tr><td><code>GND (Logic)</code></td><td><code>ESP32 GND</code></td><td><code>ESP32 GND</code></td></tr>
                  <tr><td><code>STEP</code></td><td><code>GPIO 18</code></td><td><code>GPIO 18</code></td></tr>
                  <tr><td><code>DIR</code></td><td><code>GPIO 19</code></td><td><code>GPIO 19</code></td></tr>
                  <tr><td><code>EN</code></td><td><code>GPIO 21</code> (Active LOW)</td><td><code>GPIO 21</code> (Active LOW)</td></tr>
                  <tr><td><code>MS1, MS2</code></td><td><code>ESP32 3V3</code> (1/16)</td><td><code>ESP32 3V3</code> (+ <code>MS3 → 3V3</code>)</td></tr>
                  <tr><td><code>RST &amp; SLP</code></td><td>ไม่ต้องต่อ</td><td><b>จัมป์เชื่อมกัน</b></td></tr>
                  <tr><td><code>VMOT / GND</code></td><td><code>12V 2A</code> + <code>C 100µF</code></td><td><code>12V 2A</code> + <code>C 100µF</code></td></tr>
                  <tr><td><code>Vref</code></td><td><code>0.75 – 0.95 V</code></td><td><code>0.55 – 0.75 V</code></td></tr>
                </tbody>
              </table>
            </div>
            <div className="card">
              <h2>วิธีใช้งานเว็บคุมมอเตอร์จากมือถือ (ESP32)</h2>
              <ol style={{ fontSize: 13, paddingLeft: 18, margin: '8px 0' }}>
                <li>อัปโหลดไฟล์ <code>iypt8_esp32_controller.ino</code> ลงบอร์ด ESP32 (Arduino IDE → <code>ESP32 Dev Module</code>)</li>
                <li>จ่ายไฟให้ ESP32 แล้วเชื่อม Wi-Fi จากมือถือ:<br />ชื่อ Wi-Fi: <code>IYPT8-ChalkRail</code> · รหัส: <code>12345678</code></li>
                <li>ถ้าขึ้นเตือน <i>ไม่มีอินเทอร์เน็ต</i> ให้กด <b>เชื่อมต่อต่อไป</b> (และปิด 4G/5G ชั่วคราว)</li>
                <li>เปิดเบราว์เซอร์เข้า <code>http://192.168.4.1</code></li>
                <li>กดปุ่ม <code>คาลิเบรต 10.0 cm</code> วัดด้วยไม้บรรทัดให้เป๊ะก่อนเริ่มทดลองจริง</li>
              </ol>
              <p style={{ fontSize: 12, color: 'var(--muted)' }}>
                สูตรความถี่: <code>f_step (Hz) = v (cm/s) × 800</code> (เช่น <code>15 cm/s = 12,000 Hz</code>) · ความยาวสายพานและการตั้งตึงไม่มีผลต่อความเร็ว
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
