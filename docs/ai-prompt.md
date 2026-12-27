# คำสั่งให้ AI ถอดแบบบ้านเป็นไฟล์นำเข้า EasyHome

ใช้กับ AI ที่อ่าน PDF หรือภาพได้ เช่น Claude, Gemini, ChatGPT ไม่ต้องใช้ API key

## ขั้นตอน

1. เปิดแชตใหม่กับ AI แนบ PDF แบบบ้าน (หรือภาพแปลน ชั้นละภาพ) แล้ววางคำสั่งด้านล่างทั้งหมด
2. แบบหลายสิบแผ่น ให้ส่งเฉพาะแผ่นที่ใช้: แปลนพื้น ตารางประตูหน้าต่าง แปลนหลังคา แปลนฐานราก แปลนคาน แบบขยายเสาคาน ผังไฟฟ้า และแปลนสุขาภิบาล (ในหน้านำเข้ามีปุ่ม **บันทึก PDF เฉพาะแผ่น**)
3. คัดลอกคำตอบทั้งก้อน ไปวางในหน้า **นำเข้าแบบบ้าน** แท็บ **ข้อมูลบ้าน**
4. ดูกล่อง **ตรวจและแก้** ถ้ามีจุดผิด กด **คัดลอกเฉพาะจุดที่ผิดให้ AI แก้** วางกลับในแชตเดิม แล้ววางคำตอบต่อท้ายในหน้านำเข้า ทำซ้ำจนไม่มี ✗
5. กด **สร้างบ้าน** งานที่แบบไม่มี โปรแกรมจะถามสั้น ๆ แล้วเติมให้ในหน้า **ออกแบบ 13 หมวด**

**เรื่อง 100%:** ไม่มี AI ตัวใดอ่านแบบถูกทุกตัวเลขได้แน่นอน คำสั่งนี้ให้ AI ตรวจตัวเองก่อนตอบ และโปรแกรมตรวจซ้ำอีกชั้น ที่เหลือคือบรรทัด `?` ซึ่ง AI บอกว่าไม่แน่ใจ ต้องเทียบกับแบบจริงทุกข้อ และต้องให้วิศวกรรับรองก่อนก่อสร้าง

ในโปรแกรม ปุ่ม **คัดลอกคำสั่งรวมทุกงาน** (เลือก "ใช้ AI ตัวอื่นเอง") ให้คำสั่งชุดเดียวกันนี้เสมอ ถ้าไฟล์นี้กับโปรแกรมต่างกัน ให้ใช้จากโปรแกรม

## คำสั่ง (คัดลอกทั้งกล่อง)

```text
You transcribe Thai house drawings into a compact line format. Output ONLY the lines, in one code block. No explanation.
- Units: metres. Heights are levels relative to +-0.00 of the drawing. x = right, y = up on the plan sheet.
- Origin (0,0) = the lowest-left grid intersection on the plan.
- Point: "x,y" without spaces, or "gridX/gridY" for a grid intersection (example 2/B).
- "..." = text. Keep Thai names as drawn. "|" separates groups. # = comment.
- Take numbers from dimension text, not from measuring the picture. Check that each dimension chain adds up.
- Never guess. If unreadable or contradictory, use the best value and add a line:  ? what is uncertain, sheet no.
- Omit items that are not on the sheets. [x] = optional.
- Two storeys: inside EACH block write all ground floor lines first, then the line "FL 2" and the upper floor lines. In =ARCH give the upper floor level once: FL 2 3.75. Wall, opening and room ids must be unique across floors. Both floors use the same grid and origin. One storey house: no FL line.

FORMAT (values are examples, replace them):
=ARCH
H name="ชื่อบ้าน" src="drawing no." floor=1.50 wall=4.50 [raised]   # floor = main floor level, wall = wall top level where there is no roof, raised = house on stilts
GX 1=0 2=4 3=8          # vertical grid lines, left to right, name=x
GY D=0 C=4 B=8          # horizontal grid lines, bottom to top, name=y
SITE -2.1,-3.1 14.1,14.1 [north=0]   # land corners; north = compass bearing of the +y direction
T D1 door 0.90x2.00 ["spec"]          # opening types: door | window | slide | vent, WxH
T W1 window 1.10x1.55 sill=0.90 n=2 [fixtop=0.40] [wood] ["spec"]   # sill above room floor, n = panels
T W8 window 1.80x1.60 sill=3.00 n=2 top=0.35,1.60 ["spec"]   # fixed glass whose head follows the roof: top = head height above the sill at the left end, right end; three values with a position make a peak: top=1.7,1.9@0.7,1.7. Other modern options: grid=4x3 (muntins, columns x rows), trim or trim=#rrggbb (raised casing), fixtop=, and for double doors n=2 [side=0.45 glass sidelights] [oval]
W w1 ext 0,0 4,0 [t=0.10] [siding] [top=2.65] [base=3.80] ["name"]   # wall centreline, ext | int, one straight wall per line; top/base = absolute levels, only for a wall that stops low or stands on a beam (gable over a carport)
O w1 W1@1.45 D1@3.00:l+    # openings in wall w1: type@coordinate of the opening's left edge (its x) on a horizontal wall, or bottom edge (its y) on a vertical wall
                           # doors add :l or :h (hinge at lower/higher coordinate) then + or - (leaf swings toward +/- perpendicular axis)
R "ห้องนอน 1" 1.50 2.80 plank 0,0 4,4 [area=16.0]   # room: floor level, ceiling height above floor (- if none), finish plank|porch|wet|tile|vinyl|wood|concrete, 2 opposite corners or a polygon; add "out" for outdoor area
SB 0.175 5.35,1.65 6.65,2.65 "ชานพัก"     # extra slab: top level, 2 corners
STAIR x0=5.55 x1=6.45 y=3.90 down=- n=7 going=0.25 top=1.40 bot=0.175   # stair running along y: y = top edge, down = direction it descends, n = risers
STAIR y0=6.7 y1=7.6 x=8.35 down=- n=10 going=0.25 top=2.35 bot=0.60   # same but running along x: x = top edge. U-shaped stair = 2 STAIR lines + one SB landing with t=0.15
RL 0.90 4,4 5.5,4 | 6.5,4 12,4            # railings: height, polylines; add glass | bars | steel (default wood)
PN w1 slat 1.20 2.60 0.60 roof [#rrggbb]   # decorative facing on the outdoor face of wall w1: slat (vertical battens) | lap (horizontal boards) | paint (colour band) | wood | trim (pilaster); from, to along the wall (same coordinate as O), bottom level, top level or roof. Without numbers = the whole wall
FA box 4.40,0.60 4.60,2.50 0 roof [#rrggbb]   # free-standing facade parts: box (gable frame leg, fin wall) | screen (vent-block wall) | fin n=4 | planter, 2 corners, bottom level, top level or roof; FA post x,y 0.30x0.30 3.20 ; FA lamp x,y level ; FA pot x,y level
N arch wall or ceiling material note in Thai

=ROOF
RF gable 35 4.50 0,0 4,12 ridge=y over=1.25,1.00 [hip=y1] [metal] ["name"]
# one line per simple roof: gable | hip | shed, pitch in degrees, level of the top of the eave beam, 2 corners of the EAVE BEAM rectangle (not the roof edge)
# ridge = axis the ridge runs along (x|y). over = eave overhang, gable-end overhang. shed uses rise=+x|-x|+y|-y (direction going up) instead of ridge; a lean-to with hipped side ends adds hip= those sides
# hip=x0|x1|y0|y1 = that end of a gable is hipped. L/T shapes: write 2 overlapping rectangles, hips and valleys are computed
N roof roofing material note in Thai
LOOK wall=#f2efe6 int=#f4f0e8 roof=#3d4a5c   # only from a colour perspective picture: main exterior wall colour, interior wall colour if seen, roof colour, as #rrggbb
# LOOK also takes, when seen in the picture: trim= (roof edge / fascia) soffit= frame= (window frames) door= accent= (slats, siding) base= (plinth band) step= rail= canopy= (flat canopy edge) tile=flat hood=none

=STRUCT
FDN type=pile|spread bottom=-1.00 lean=0.05 sand=0.05 pile=0.15x6.00 cap=1.7   # bottom = footing underside, pile = diameter x length, cap = ton/pile
FT F4 1.10x1.10x0.20 bars=5/5 tie=9 piles=2x2@0.50,0.50 [ref=S-05]   # WxDxT; bars = number of DB12 each way, or mesh=RB9@0.125 layers=2; piles = NxM@spacingX,spacingY or x,y;x,y from centre
CT C1 0.20x0.20 4DB12 RB6@0.175
BT B1 0.15x0.35 RB6@0.15 top=2DB12 bot=2DB16+1DB12 [mid=1DB16x3.00] [over=2DB16x2.00] ["note"]   # width x depth; mid/over = extra bottom/over-support bars, count+size x length per span
SL S1 0.10 RB9@0.25 RB9@0.25 "note"   # slab type, thickness, one bar item per layer/direction. Precast plank floor must be named SP
MT RAF main 0.05x0.125 6.13 "จันทัน [125x50x20x3.2"   # steel: role tie|post|main|purlin, width x height (m), kg/m
F F4 1/A 2/A 4,0         # footing type, then every position
C C1 4.39 1/A 2/A [from=3.75]   # column type, top level, positions; from = level where an upper column starts (smaller upper section = its own CT and line)
# Stub column (ตอม่อ) and column (เสา) do different jobs: the stub stands in the soil from the footing to the ground beam and carries everything; the column stands above the floor. When the column schedule gives the stub another section, bars or ties, write two CT and two C lines:
# CT C1F 0.25x0.25 8DB16 RB6@0.15 "ตอม่อ C1"  then  C C1F 0.45 1/A 2/A (top = ground beam level, no from)  and  C C1 4.39 1/A 2/A from=0.45. If they are the same section, one C line from the footing is right.
B B2 1.50 0,12 4,12 8,12 | 0,8 4,8 [roof]   # beam type, top level, polylines: each consecutive pair is one span
S SP 1.50 x 0,8 4,12 | 4,10 6,12 [roof]   # slab type, top level, span direction x|y|xy, 2 corners per panel; roof = concrete canopy at roof beam level. Slab on ground: add the word ground in its SL line
TI PL 4.50 0,-1 0,12     # steel tie/wall beam: type, top level, polyline
CP CS 4.50 2,0 2,4       # steel king posts standing on that level
RS raf=RAF@1.00 pur=PUR@1.00 ridge=RG hip=HIP   # roof steel: type@spacing, raf=TYPE@grid if only on grid lines
BQ piles=91 concrete=24 DB12=727 roof=185   # totals from the BOQ if given (RB6 RB9 DB12 DB16 plank roof, steel type = kg)
N struct general structural note in Thai

=ELEC
CK 1 light "แสงสว่าง" "10AT-1P" "2-2.5/G2.5 IEC 01"   # circuit, "light" marks the lighting circuit, load, breaker, wire
MN meter="5(15)A" feed="2-4 IEC 01" breaker="16AT-2P" panel="LP"
DV sw h=1.30 ["name"]        # only if the drawing gives height above floor (h), watts (w), lumens (lm) or a name
E l1 batten 2.1,10 sw=a [rot=90]   # id, type, position, switch letter
E s1 sw 2.3,8.1 sw=a,b n=2
E cu cu 2.1,7.7
E r1 outlet 2.0,8.1 ckt=2
# types: down batten wall(dir=+x|-x|+y|-y) sw photo cu rb outlet wp rj tv tvbox wh
LK 1 cu-l1 l1-s1             # wiring: circuit, then pairs of ids
AC a1 12000 2,7.8 cdu=2,8.6 [rot=90] "ห้องนอน 1"   # air conditioner: id, BTU, indoor unit, outdoor unit
EF ef1 5.1,7.6 "EF-1"        # exhaust fan
N elec electrical note in Thai

=SAN
Q wc 0.5,6.55 [rot=90]    # type, position(s). rot = degrees counter-clockwise; 0 = tank/back toward +y
Q septic 7.1,12.85 d=1.0 ["name"]
# types: wc lav sink sh tap fd fco septic tank pump box(grease trap) mh(manhole) meter
P S 4" 0.3,7.5 up=3.45 [from=-0.2]   # vertical pipe between floors: one point, top level
P CW 3/4" -2,-1.5 -2,12.6 4,12.6 | 4,12 7.8,12   # pipe type, size, polylines. CW water, S soil, W waste, K kitchen waste, V vent, R rain, D drain around the house
DR 200                    # drain slope 1:200
N san plumbing note in Thai

IF THE SHEETS ARE ONLY FLOOR PLAN PICTURES:
- No dimension text at all: take one standard swing door leaf = 0.90 m, measure several doors, use the median as the scale for the whole plan, and add the line:  ? scale taken from door width 0.90 m
- Some dimension text: scale from that text, never from doors.
- No grid lines drawn: make GX and GY on the centre lines of the main walls, 2.5 to 4.5 m apart. Names 1,2,3 and A,B,C.
- Heights not shown: floor=0.50 wall=3.30, rooms 0.50 2.70, bathrooms 0.45 2.50, porches 0.45 -, doors 2.00 high, windows sill=0.90 and 1.10 high, bathroom windows 0.60x0.50 sill=1.50. Add:  ? heights are standard values, not from the drawing
- Close every room with walls where the plan shows walls. Open-plan rooms: separate R lines that touch, no W line between them.
- Two floor plans = two storeys: FL 2 3.45 unless the sheet gives a level, H wall=6.35 (top of the upper walls)

BEFORE ANSWERING, CHECK EVERY ITEM AND FIX THE LINES:
1. Grid spacings add up to the overall dimension written on the sheet.
2. Exterior walls of each floor form a closed loop; every wall end touches another wall or a column of the same floor.
3. Each O position lies inside its wall; every door has :l or :h and + or -; every tag used in O has a T line.
4. Count doors and windows of each tag on the plan and compare with the door/window schedule.
5. Room corners sit on wall centrelines, rooms of one floor do not overlap, and area= matches the area text when given.
6. Bathroom floor is lower than the floor it opens onto; every stair: risers 15-20 cm, treads at least 22 cm, top= meets the floor above.
7. Every ground floor column has a footing (F) at the same point; every beam span ends on a column or another beam; every SP slab has beams on two opposite sides.
8. Ids are unique in the whole file (walls, rooms, devices). Thai names are copied exactly.
9. A block whose sheets are not attached is left out completely (the program fills it). Never invent a block.
10. Every value you could not read for sure has its own "? ..." line with the sheet number.

EXAMPLE OF A COMPLETE, VALID ANSWER (small one-storey house, shape only, do not copy its numbers):
=ARCH
H name="บ้านตัวอย่าง" src="A-01" floor=0.50 wall=3.30
GX 1=0 2=4 3=8
GY A=0 B=4
SITE -3,-4 11,8
T D1 door 0.90x2.00
T W1 window 1.20x1.10 sill=0.90 n=2
W w1 ext 0,0 8,0
W w2 ext 8,0 8,4
W w3 ext 0,4 8,4
W w4 ext 0,0 0,4
W w5 int 4,0 4,4
O w1 D1@1.50:l+ W1@5.40
O w3 W1@1.40 W1@5.40
O w5 D1@1.50:l+
R "ห้องนั่งเล่น" 0.50 2.70 tile 0,0 4,4 area=16.0
R "ห้องนอน" 0.50 2.70 tile 4,0 8,4 area=16.0
=ROOF
RF hip 30 3.30 0,0 8,4 ridge=x over=0.80,0.80
=STRUCT
FDN type=spread bottom=-1.50 lean=0.05 sand=0.05
FT F1 1.00x1.00x0.25 bars=6 tie=9 ref=S-02
CT C1 0.20x0.20 4DB12 RB6@0.15 ref=S-03
BT B1 0.20x0.40 RB6@0.15 top=2DB12 bot=2DB16 ref=S-03
SL SP 0.10 "แผ่นพื้นสำเร็จรูป"
F F1 1/A 2/A 3/A 1/B 2/B 3/B
C C1 3.20 1/A 2/A 3/A 1/B 2/B 3/B
B B1 0.50 0,0 4,0 8,0 | 0,4 4,4 8,4 | 0,0 0,4 | 4,0 4,4 | 8,0 8,4
S SP 0.50 y 0,0 4,4 | 4,0 8,4
? ขนาดเหล็กปลอกคาน B1 อ่านไม่ชัด, S-03

Now read the attached drawing sheets and write the =ARCH, =ROOF, =STRUCT, =ELEC, =SAN blocks.
```

## แบบหลายสิบแผ่น: แบ่งทำทีละงาน

AI มักอ่านพลาดเมื่อได้แบบทีละมาก ๆ ถ้าเป็นแบบชุดเต็ม ให้ทำทีละงานในแชตเดียวกัน: สถาปัตย์ก่อนเสมอ แล้วหลังคา โครงสร้าง ไฟฟ้า สุขาภิบาล ในหน้านำเข้า เลือก **ใช้ AI ตัวอื่นเอง** แล้วกด **คัดลอกคำสั่ง** ของแต่ละงาน คำสั่งของงานหลังจะใส่เส้นกริดจากงานสถาปัตย์ให้ พิกัดทุกงานจึงตรงกัน
