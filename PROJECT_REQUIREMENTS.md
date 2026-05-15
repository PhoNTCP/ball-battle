# Ball Status Battle Arena - Web Game Requirements

## 1. Project Overview

ต้องการสร้างเกม Web-based 2D simulation battle game ที่ได้แรงบันดาลใจจากคลิปแนวลูกบอลหลายลูกที่มีสถานะ/พลังแตกต่างกัน แล้วปล่อยให้ต่อสู้กันในสนามแบบ physics simulation

แนวคิดหลักของเกมคือ:

> ผู้เล่นเลือกหรือสุ่มลูกบอลหลายลูกที่มีธาตุ/สถานะ/ความสามารถเฉพาะตัว จากนั้นปล่อยลงในสนามที่มีฟิสิกส์จริง เช่น การชน การกระเด้ง แรงกระแทก ความเร็ว มวล และสิ่งกีดขวางต่าง ๆ โดยแต่ละรอบจะเกิดเหตุการณ์สุ่มในแผนที่ ทำให้การต่อสู้แต่ละครั้งไม่ซ้ำกัน

เกมควรให้ความรู้สึกเหมือนเป็นการดู simulation ที่คาดเดาไม่ได้ สนุก ลุ้น และมี chaos ที่ควบคุมได้ ไม่ใช่แค่ลูกบอลเด้งชนกันธรรมดา

ตัวอย่างภาพที่ต้องการ:
- ลูกบอลหลายสีวิ่ง/เด้งอยู่ในสนาม
- แต่ละลูกมี HP bar, status icon, particle effect
- มี map แตกต่างกัน เช่น เมือง, โรงงาน, ลานน้ำแข็ง, สนามไฟฟ้า
- แต่ละ map มี event เฉพาะ เช่น รถวิ่งชน, ตึกเด้ง, ฟ้าผ่า, พื้นลื่น, กับดัก
- มีเสียงชน เสียงสกิล เสียง background ambient และเพลงต่อสู้ที่ดี

---

## 2. Target Platform

สร้างเป็น Web Application ที่เล่นบน browser ได้

### Required stack

ใช้ stack หลักดังนี้:

- Next.js 15 หรือใหม่กว่า
- TypeScript
- Phaser 3
- Matter Physics หรือ Arcade Physics ถ้าเหมาะกว่า
- Zustand สำหรับ game state / UI state
- Tailwind CSS สำหรับ UI รอบเกม
- ไม่ต้องทำ backend ในเฟสแรก
- ไม่ต้องทำระบบ login ในเฟสแรก

### Important

ตัวเกมหลักควร render ผ่าน Canvas/WebGL ไม่ควรใช้ DOM animation สำหรับตัว gameplay หลัก

---

## 3. Core Game Concept

เกมนี้เป็น simulation battle ระหว่างลูกบอลหลายลูก

แต่ละลูกบอลมีคุณสมบัติ เช่น:

- HP
- Attack
- Defense
- Speed
- Mass
- Bounce
- Critical Chance
- Status Type
- Skill
- Team
- Size
- Color
- Sound profile
- Particle effect

เมื่อลูกบอลชนกัน จะเกิด damage ตามแรงปะทะ และอาจเกิด status effect ตามประเภทของลูกบอล

ตัวอย่าง:

- Fire Ball: ชนแล้วทำให้ศัตรูติด Burn
- Ice Ball: ชนแล้วทำให้ศัตรู Slow
- Electric Ball: มีโอกาส Stun
- Poison Ball: ทำ damage ต่อเนื่อง
- Tank Ball: มวลสูง ชนแรง แต่ช้า
- Speed Ball: เร็ว หลบเก่ง แต่ HP ต่ำ
- Vampire Ball: ชนแล้วดูดเลือด
- Explosive Ball: เมื่อตายจะระเบิด
- Shield Ball: มีโล่รับ damage เป็นช่วง ๆ
- Magnet Ball: ดูดลูกบอลหรือ item ใกล้เคียง

---

## 4. Main Gameplay Loop

เกมควรมี gameplay loop ดังนี้:

1. ผู้เล่นเข้าเกม
2. เลือกโหมดการเล่น
3. เลือก map หรือสุ่ม map
4. เลือกจำนวนลูกบอล / ทีม / preset
5. เริ่ม battle
6. ลูกบอลต่อสู้กันเองด้วย physics
7. Map event เกิดขึ้นเป็นระยะ
8. ลูกบอลใช้ passive / status / skill ตามเงื่อนไข
9. เหลือทีมสุดท้ายหรือบอลสุดท้ายเป็นผู้ชนะ
10. แสดงผลลัพธ์ เช่น winner, damage dealt, kill count, survival time
11. สามารถ replay, random ใหม่, หรือเล่นรอบต่อไป

---

## 5. Game Modes

ให้เตรียม architecture รองรับหลายโหมด แต่เฟสแรกทำ Sandbox ก่อน

### 5.1 Sandbox Mode

ผู้เล่นสามารถตั้งค่าเองได้ เช่น:

- จำนวนลูกบอล
- ประเภทลูกบอล
- จำนวนทีม
- ขนาดสนาม
- เปิด/ปิด map event
- ความถี่ event
- เปิด/ปิดเสียง
- ความเร็ว simulation

### 5.2 Auto Battle Mode

ระบบสุ่มทีมและปล่อยให้ต่อสู้กันเอง

เหมาะกับการดู simulation แบบคลิปสั้น

### 5.3 Tournament Mode

ลูกบอลหรือทีมหลายทีมแข่งกันแบบ bracket

ตัวอย่าง:
- 16 balls
- 8 teams
- แพ้คัดออก
- มี champion ตอนจบ

### 5.4 Evolution Mode

ลูกบอลที่ชนะจะได้รับ upgrade เช่น:
- +HP
- +Speed
- +Mass
- +Damage
- ได้ passive ใหม่
- กลายพันธุ์เป็น version ใหม่

ยังไม่ต้องทำในเฟสแรก แต่ให้เตรียม data structure รองรับ

---

## 6. Map System

เกมต้องมีระบบ map ที่ยืดหยุ่น และแต่ละ map ต้องมี identity ชัดเจน

Map ไม่ควรเป็นแค่พื้นหลัง แต่ต้องมีผลต่อ gameplay จริง

แต่ละ map ควรประกอบด้วย:

- Background
- Boundary
- Obstacles
- Bounce objects
- Hazards
- Random events
- Ambient sound
- Event sound
- Lighting / visual tone
- Map-specific rules

---

## 7. Example Maps

### 7.1 City Chaos Map

ธีม: เมืองวุ่นวาย มีถนน ตึก รถ และสิ่งก่อสร้าง

Visual:
- พื้นถนน
- ตึกด้านข้าง
- ทางม้าลาย
- ป้ายไฟ
- รถวิ่งผ่านเป็นระยะ
- ตึกหรือป้ายบางจุดเด้งได้

Map mechanics:
- มีรถขับผ่านแนวนอนหรือแนวตั้งแบบสุ่ม
- รถชนลูกบอลแล้วสร้าง damage
- ตึกบางจุดเป็น bounce wall ทำให้ลูกบอลเด้งแรงกว่าปกติ
- มี manhole หรือท่อระบายน้ำที่สุ่มผลักลูกบอลขึ้น
- มี traffic light event ที่เปลี่ยน pattern รถ

Events:
- Random Car Rush
- Bus Heavy Crash
- Neon Sign Electric Shock
- Bouncy Building Wall
- Road Oil Spill

Example event:
รถสุ่มวิ่งจากซ้ายไปขวา ทุก 8-15 วินาที หากชนลูกบอลจะทำ damage ตามความเร็วรถ และผลักลูกบอลออกไปแรง ๆ

---

### 7.2 Factory Hazard Map

ธีม: โรงงานอุตสาหกรรม

Visual:
- พื้นเหล็ก
- ท่อไอน้ำ
- สายพาน
- เครื่องจักร
- ประกายไฟ

Map mechanics:
- สายพานพาลูกบอลไหลไปทิศทางหนึ่ง
- เครื่องจักรกระแทกพื้นที่เป็นจังหวะ
- พื้นบางจุดร้อน ทำ burn damage
- Steam vent พ่นไอน้ำผลักลูกบอล
- Magnet crane ดูดลูกบอลเข้าใกล้ตรงกลางชั่วคราว

Events:
- Steam Burst
- Conveyor Speed Up
- Crusher Slam
- Fire Leak
- Magnet Pull

---

### 7.3 Ice Lake Map

ธีม: ลานน้ำแข็ง

Visual:
- พื้นน้ำแข็ง
- รอยแตก
- หมอกเย็น
- แสงสีฟ้า

Map mechanics:
- Friction ต่ำ ทำให้ลูกบอลลื่น
- ลูกบอลหยุดยาก
- บางพื้นที่เป็นน้ำแข็งบาง ถ้าอยู่ค้างนานจะร้าว
- มี ice spike โผล่ขึ้นมาแบบสุ่ม
- ลูกบอลประเภท Ice ได้ bonus

Events:
- Ice Crack
- Snow Storm
- Freeze Pulse
- Sliding Boost
- Ice Spike

---

### 7.4 Electric Grid Map

ธีม: สนามทดลองไฟฟ้า

Visual:
- พื้น grid
- เสาไฟฟ้า
- สายฟ้า
- effect ไฟฟ้าสีเหลือง/ม่วง

Map mechanics:
- พื้นบางช่องมีไฟช็อต
- Lightning strike สุ่มตำแหน่ง
- ลูกบอล Electric ได้ bonus
- น้ำหรือ metal object ช่วยกระจายไฟฟ้าได้
- ถ้าลูกบอลชนเสาไฟ อาจเกิด chain lightning

Events:
- Lightning Strike
- Electric Field
- Chain Shock
- Power Surge
- Blackout Moment

---

### 7.5 Lava Core Map

ธีม: พื้นลาวา / ภูเขาไฟ

Visual:
- พื้นหินดำ
- ลาวา
- ควัน
- เปลวไฟ

Map mechanics:
- ขอบสนามบางส่วนเป็นลาวา
- มี lava wave ไหลผ่าน
- Fire Ball ได้ bonus
- Ice Ball เสียเปรียบ
- พื้นบางจุดระเบิดหลังมี warning indicator

Events:
- Lava Wave
- Fire Eruption
- Meteor Drop
- Heat Pulse
- Burning Zone

---

## 8. Random Map Generation

ต้องการให้ map มีความสุ่มในแต่ละรอบ ไม่ซ้ำกัน 100%

การสุ่มควรควบคุมได้ด้วย seed

ตัวอย่าง random elements:
- ตำแหน่ง obstacle
- จำนวน hazard
- ทิศทาง event
- จุด spawn ลูกบอล
- ตำแหน่ง item
- event schedule
- weather / ambient
- map modifier

ควรมีระบบ seed เช่น:

```ts
type MapSeed = {
  seed: string;
  mapType: "city" | "factory" | "ice" | "electric" | "lava";
  obstacleDensity: number;
  hazardLevel: number;
  eventFrequency: number;
};