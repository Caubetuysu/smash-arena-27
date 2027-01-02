# Thư mục Model 3D VĐV (`assets/models/athletes/`)

Game hiện tích hợp **5 model `.glb` nhẹ (~8.5 MB tổng cộng)** kết hợp hồ sơ ngoại hình **`ATHLETE_LIKENESS`** (màu tóc, sắc da, vóc dáng, băng đô, áo đấu đặc trưng) cho đủ **22 VĐV BWF** trong `BOT_ROSTER` (`js/ai.js`), đồng thời bạn vẫn có thể thả file riêng `<id>.glb` bất cứ lúc nào để ghi đè 1-1!

## 1. Nguồn model & Ghi nhận tác giả (Attribution)

| File | Vai trò / VĐV sử dụng | Dung lượng | Tác giả & Giấy phép |
|---|---|---|---|
| `../player.glb` | Người chơi + 16 VĐV nam châu Á + HLV | `2.06 MB` | *Cristiano Ronaldo – 3D Rigged* by **amirata_3201** (Sketchfab, CC Attribution) |
| `../opponent.glb` | Fallback nữ mặc định | `2.60 MB` | *Sporty Girl _Rigged_ Free.* by **NABEEL619** (Sketchfab, CC Attribution) |
| `male_euro.glb` | `axelsen`, `andersantonsen` | `1.42 MB` | *Ready Player Me male avatar* by **Ready Player Me** (Sketchfab, CC BY-NC-SA 4.0) |
| `female_asian.glb` | `anseyoung`, `chenyufei` | `1.24 MB` | *Ready Player Me female avatar* by **Ready Player Me** (Sketchfab, CC BY-NC-SA 4.0) |
| `female_pony.glb` | `tty`, `nguyenthuylinh` | `1.14 MB` | *Ready Player Me female avatar* (ponytail) by **Ready Player Me** (Sketchfab, CC BY-NC-SA 4.0) |

> **Lưu ý giấy phép:** 3 mẫu Ready Player Me mang giấy phép **CC BY-NC-SA 4.0** (phi thương mại, ghi nguồn).

## 2. Ánh xạ đủ 22 ID VĐV (`BOT_ROSTER`)

### 18 VĐV nam
| ID file ghi đè | Tên VĐV | Quốc gia | Base `.glb` hiện dùng | Điểm nhấn nhận diện (`ATHLETE_LIKENESS`) |
|---|---|---|---|---|
| `lindan.glb` | Lin Dan | CN | `player.glb` | Áo đen huyền thoại, băng đô vàng |
| `lcw.glb` | Lee Chong Wei | MY | `player.glb` | Áo đen Malaysia, dáng thon nhanh |
| `axelsen.glb` | Viktor Axelsen | DK | `male_euro.glb` | Cao ráo (`1.07×`), băng đô trắng |
| `momota.glb` | Kento Momota | JP | `player.glb` | Áo trắng/navy Nhật Bản |
| `ctc.glb` | Chou Tien Chen | TW | `player.glb` | Áo xanh dương, băng đô trắng |
| `lyd.glb` | Lee Yong Dae | KR | `player.glb` | Áo xanh đen Hàn Quốc |
| `zsw.glb` | Zheng Siwei | CN | `player.glb` | Áo đỏ đô Trung Quốc |
| `shiyuqi.glb` | Shi Yuqi | CN | `player.glb` | Áo xanh đen đậm |
| `anthonyginting.glb` | Anthony Ginting | ID | `player.glb` | Áo trắng/quần đỏ Indonesia, dáng nhanh |
| `jonatanchristie.glb` | Jonatan Christie | ID | `player.glb` | Dáng vạm vỡ (`1.06×`), áo xanh ngọc |
| `kunlavut.glb` | Kunlavut Vitidsarn | TH | `player.glb` | Áo xanh navy Thái Lan |
| `andersantonsen.glb` | Anders Antonsen | DK | `male_euro.glb` | Cao châu Âu (`1.04×`) |
| `kodainaraoka.glb` | Kodai Naraoka | JP | `player.glb` | Áo trắng xám Nhật Bản |
| `leeziijia.glb` | Lee Zii Jia | MY | `player.glb` | Cao khỏe (`1.05×`), áo vàng đen |
| `lohkeanyew.glb` | Loh Kean Yew | SG | `player.glb` | Áo xanh dương sáng Singapore |
| `nguyentienminh.glb` | Nguyễn Tiến Minh | VN | `player.glb` | Áo trắng/quần đỏ đô, băng đô vàng |
| `leducphat.glb` | Lê Đức Phát | VN | `player.glb` | Cao (`1.04×`), áo navy Việt Nam |
| `nguyenhaidang.glb` | Nguyễn Hải Đăng | VN | `player.glb` | Dáng gọn, áo xám xanh |

### 4 VĐV nữ
| ID file ghi đè | Tên VĐV | Quốc gia | Base `.glb` hiện dùng | Điểm nhấn nhận diện (`ATHLETE_LIKENESS`) |
|---|---|---|---|---|
| `tty.glb` | Tai Tzu Ying | TW | `female_pony.glb` | Tóc buộc cao, băng đô trắng |
| `anseyoung.glb` | An Se-young | KR | `female_asian.glb` | Nữ châu Á tóc đen thẳng |
| `chenyufei.glb` | Chen Yufei | CN | `female_asian.glb` | Nữ châu Á tóc đen thẳng |
| `nguyenthuylinh.glb` | Nguyễn Thùy Linh | VN | `female_pony.glb` | Tóc buộc cao năng động |

## 3. Ghi đè bằng model 3D riêng cho bất kỳ VĐV nào
Chỉ cần thả file `.glb` (chuẩn xương Mixamo / Ready Player Me / Blender, A-Pose/T-Pose, tay trống, texture 1K + DRACO) vào đúng tên ID (ví dụ `lindan.glb`), rồi:
- **Local (`npm start`):** tự động nhận ngay qua `/api/models`.
- **GitHub Pages:** cập nhật `"byId"` trong `../manifest.json`.
