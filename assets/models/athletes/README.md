# Thư mục Model 3D VĐV (`assets/models/athletes/`) & Tài nguyên `v53`

Game hiện tích hợp **7 model `.glb` nhẹ (~10.8 MB tổng cộng)** kết hợp hồ sơ ngoại hình **`ATHLETE_LIKENESS`** (màu tóc, sắc da, vóc dáng, băng đô, áo đấu đặc trưng) cho đủ **22 VĐV BWF** trong `BOT_ROSTER` (`js/ai.js`), cùng **thư viện mocap thật (`218 KB`)**, **HDRI IBL**, **sàn gỗ PBR**, và **Smash VFX**. Bạn vẫn có thể thả file riêng `<id>.glb` bất cứ lúc nào để ghi đè 1-1!

## 1. Nguồn model VĐV & Ghi nhận tác giả (Attribution)

| File | Vai trò / VĐV sử dụng | Dung lượng | Tác giả & Giấy phép |
|---|---|---|---|
| `../player.glb` | Người chơi + 12 VĐV nam châu Á + HLV | `2.06 MB` | *Cristiano Ronaldo – 3D Rigged* by **amirata_3201** (Sketchfab, **CC Attribution**) |
| `../opponent.glb` | Fallback nữ mặc định | `2.60 MB` | *Sporty Girl _Rigged_ Free.* by **NABEEL619** (Sketchfab, **CC Attribution**) |
| `male_athletic.glb` | `jonatanchristie`, `leeziijia`, `ctc`, `leducphat` | `1.21 MB` (`13.6k tris`) | *Muscular Man Base Body* (LOD1 + Auto-Rigged) — **3DLabTools Original Content License** *(thương mại OK, không bắt buộc ghi nguồn)* |
| `female_athletic.glb` | `chenyufei`, `nguyenthuylinh` | `1.15 MB` (`14.0k tris`) | *Female Character in T-Shirt and Shorts* (LOD1 + Auto-Rigged) — **3DLabTools Original Content License** *(thương mại OK, không bắt buộc ghi nguồn)* |
| `male_euro.glb` | `axelsen`, `andersantonsen` | `1.42 MB` | *Ready Player Me male avatar* by **Ready Player Me** (Sketchfab, **CC BY-NC-SA 4.0**) |
| `female_asian.glb` | `anseyoung` | `1.24 MB` | *Ready Player Me female avatar* by **Ready Player Me** (Sketchfab, **CC BY-NC-SA 4.0**) |
| `female_pony.glb` | `tty` | `1.14 MB` | *Ready Player Me female avatar* (ponytail) by **Ready Player Me** (Sketchfab, **CC BY-NC-SA 4.0**) |

> **Lưu ý giấy phép:** 2 mẫu `male_athletic.glb` / `female_athletic.glb` dùng *3DLabTools Original Content License* (được dùng thương mại & chỉnh sửa, không phân phối lại file gốc độc lập). 3 mẫu Ready Player Me mang giấy phép **CC BY-NC-SA 4.0** (phi thương mại, ghi nguồn).

## 2. Tài nguyên bổ sung `v53` (Mocap, HDRI, PBR, VFX)

| Tài nguyên | Đường dẫn | Giấy phép & Ghi nguồn |
|---|---|---|
| Mocap 8 clip (`Idle`, `Walk_Fwd`, `Run_4Dir`, `Gym_Lunge`, `Gym_Arm_Circle`) | `assets/models/animations/badminton_mocap.json` (`218 KB`) | Trích xuất từ *Locomotion Animation Pack* & *Gym Animation Pack* qua **3DLabTools**. Required credit: *"Bone proportions and rest pose are adapted from 'UE5 Male Mannequin - Manny - Web Ready' by SketchPunk, CC BY 4.0."* |
| HDRI sân đấu | `assets/env/empty_warehouse_01_1k.hdr` (`1.59 MB`) | *Empty Warehouse 01* by Sergej Majboroda / **Poly Haven** (**CC0 1.0**) |
| HDRI Locker 3D | `assets/env/photo_studio_01_1k.hdr` (`1.52 MB`) | *Photo Studio 01* by Sergej Majboroda / **Poly Haven** (**CC0 1.0**) |
| VFX Smash | `assets/vfx/slash_01.png`, `assets/vfx/magic_04.png` | Particle Pack by **Kenney** (**CC0 1.0**) |
| Sàn gỗ PBR | `assets/textures/wood/WoodFloor001_1K-JPG_*.jpg` | *WoodFloor001* by **ambientCG** (**CC0 1.0**) |

## 3. Ánh xạ đủ 22 ID VĐV (`BOT_ROSTER`)

### 18 VĐV nam
| ID file ghi đè | Tên VĐV | Quốc gia | Base `.glb` hiện dùng | Điểm nhấn nhận diện (`ATHLETE_LIKENESS`) |
|---|---|---|---|---|
| `lindan.glb` | Lin Dan | CN | `player.glb` | Áo đen huyền thoại, băng đô vàng |
| `lcw.glb` | Lee Chong Wei | MY | `player.glb` | Áo đen Malaysia, dáng thon nhanh |
| `axelsen.glb` | Viktor Axelsen | DK | `male_euro.glb` | Cao ráo (`1.07×`), băng đô trắng |
| `momota.glb` | Kento Momota | JP | `player.glb` | Áo trắng/navy Nhật Bản |
| `ctc.glb` | Chou Tien Chen | TW | `male_athletic.glb` | Thể hình săn chắc, băng đô trắng |
| `lyd.glb` | Lee Yong Dae | KR | `player.glb` | Áo xanh đen Hàn Quốc |
| `zsw.glb` | Zheng Siwei | CN | `player.glb` | Áo đỏ đô Trung Quốc |
| `shiyuqi.glb` | Shi Yuqi | CN | `player.glb` | Áo xanh đen đậm |
| `anthonyginting.glb` | Anthony Ginting | ID | `player.glb` | Áo trắng/quần đỏ Indonesia, dáng nhanh |
| `jonatanchristie.glb` | Jonatan Christie | ID | `male_athletic.glb` | Thể hình vạm vỡ (`1.06×`) |
| `kunlavut.glb` | Kunlavut Vitidsarn | TH | `player.glb` | Áo xanh navy Thái Lan |
| `andersantonsen.glb` | Anders Antonsen | DK | `male_euro.glb` | Cao châu Âu (`1.04×`) |
| `kodainaraoka.glb` | Kodai Naraoka | JP | `player.glb` | Áo trắng xám Nhật Bản |
| `leeziijia.glb` | Lee Zii Jia | MY | `male_athletic.glb` | Cao khỏe (`1.05×`) |
| `lohkeanyew.glb` | Loh Kean Yew | SG | `player.glb` | Áo xanh dương sáng Singapore |
| `nguyentienminh.glb` | Nguyễn Tiến Minh | VN | `player.glb` | Áo trắng/quần đỏ đô, băng đô vàng |
| `leducphat.glb` | Lê Đức Phát | VN | `male_athletic.glb` | Cao (`1.04×`), dáng thể thao |
| `nguyenhaidang.glb` | Nguyễn Hải Đăng | VN | `player.glb` | Dáng gọn, áo xám xanh |

### 4 VĐV nữ
| ID file ghi đè | Tên VĐV | Quốc gia | Base `.glb` hiện dùng | Điểm nhấn nhận diện (`ATHLETE_LIKENESS`) |
|---|---|---|---|---|
| `tty.glb` | Tai Tzu Ying | TW | `female_pony.glb` | Tóc buộc cao, băng đô trắng |
| `anseyoung.glb` | An Se-young | KR | `female_asian.glb` | Nữ châu Á tóc đen thẳng |
| `chenyufei.glb` | Chen Yufei | CN | `female_athletic.glb` | Dáng thể thao tả thực |
| `nguyenthuylinh.glb` | Nguyễn Thùy Linh | VN | `female_athletic.glb` | Dáng thể thao tả thực |

## 4. Ghi đè bằng model 3D riêng cho bất kỳ VĐV nào
Chỉ cần thả file `.glb` (chuẩn xương Mixamo / Ready Player Me / UE5 Manny / 3DLabTools Master Rig, A-Pose/T-Pose, tay trống, texture 1K + DRACO/Meshopt) vào đúng tên ID (ví dụ `lindan.glb`), rồi:
- **Local (`npm start`):** tự động nhận ngay qua `/api/models`.
- **GitHub Pages:** cập nhật `"byId"` trong `../manifest.json`.
