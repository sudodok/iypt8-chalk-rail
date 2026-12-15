'use client';

import { useState } from 'react';

type TabKey = '3d' | 'stl';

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

export default function HomePage() {
  const [tab, setTab] = useState<TabKey>('3d');

  return (
    <div className="wrap">
      <header className="header">
        <div>
          <h1>IYPT 2027 / TYPT 2570 — ข้อ 8: Dotted Line Trick</h1>
          <p>โมเดล 3D รางเลื่อนกระดานดำมอเตอร์ &amp; ชุดจับชอล์กไม้บรรทัดเหล็กปรับองศา 2 ทาง</p>
        </div>
        <nav className="nav">
          <button className={`tab-btn ${tab === '3d' ? 'active' : ''}`} onClick={() => setTab('3d')}>
            โมเดล 3D
          </button>
          <button className={`tab-btn ${tab === 'stl' ? 'active' : ''}`} onClick={() => setTab('stl')}>
            ดาวน์โหลดไฟล์ STL (13 ชิ้น)
          </button>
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

      {tab === 'stl' && (
        <section className="card">
          <h2>รายการไฟล์ STL ทั้ง 13 แบบ (0 Support · Creality K2)</h2>
          <div className="scroll-x">
            <table>
              <thead>
                <tr>
                  <th>กลุ่ม</th>
                  <th>ไฟล์ STL</th>
                  <th>จำนวนพิมพ์</th>
                  <th>ขนาดพิมพ์ (mm)</th>
                  <th>รายละเอียด</th>
                  <th style={{ width: 110 }}>ดาวน์โหลด</th>
                </tr>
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
        </section>
      )}
    </div>
  );
}
