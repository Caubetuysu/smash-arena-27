# Smash Arena 27 — Cầu Lông 3D

Game cầu lông 3D xây dựng bằng **Three.js 0.188** (đã đóng gói sẵn tại `vendor/three/` để chạy tĩnh 100% trên GitHub Pages, không cần bước build), vật lý lực cản khí động 3 chiều chuẩn BWF, 8 Bot cao thủ có thể lực thực tế, **4 nút kỹ năng tự thích ứng**, thay cầu 2 tầng (`< 90%` yêu cầu, `< 50%` tự động), **Highlight tự động (slow-mo)**, **IRS Hawk-Eye**, và máy chủ **WebSocket 1v1 Online**.

## 1. Tính năng nổi bật

- **Nhà thi đấu 3D chuẩn BWF**: góc nhìn trọn sân (`TV` / `Gần` / `Ngang`), bảng LED nhà tài trợ, trọng tài chính & giao cầu, bảng điểm 3D sống, chế độ đồ họa **Mượt / Cao**.
- **8 Bot cao thủ & 4 độ khó** (`Tập chơi`, `Dễ`, `Vừa`, `Khó`): Lin Dan, Lee Chong Wei, Viktor Axelsen, Kento Momota, Chou Tien Chen, Tai Tzu Ying cùng các lối chơi công–thủ cân bằng có **suy giảm thể lực & sai số tự nhiên**.
- **4 nút kỹ năng tự thích ứng** (`K`, `J`, `L`, `Space`) tự đổi nhãn theo vị trí sát lưới / giữa sân / cuối sân: *Đập cầu, Tạt cầu, Chặn lưới, Đẩy sâu, Kéo lưới, Bỏ lưới, Bỏ nhỏ, Phông cầu, Nâng cầu, Giao cầu*.
- **Độ mòn & thay cầu**: `< 90%` hiện nút yêu cầu thay cầu (`T`), `< 50%` tự động thay cầu mới.
- **Highlight & IRS Hawk-Eye**: tự bắt pha cầu đẹp để phát lại slow-mo (`H`), xem lại pha vừa đánh (`R`), khiếu nại IRS (`I`).
- **Đấu Online 1v1**: tạo phòng 6 ký tự, ghép trận nhanh, camera Host/Guest tự đảo chiều để cả 2 cùng nhìn trọn sân từ sau lưng mình.

## 2. Chạy phát triển web local (`dev`)

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:8080`.
Server `server.js` phục vụ chung cả:
- Static frontend (`/`, `/css`, `/js`, `/vendor/three/...`)
- Health check: `GET /health`
- Danh sách phòng mở: `GET /api/rooms`
- WebSocket đấu Online: `ws://localhost:8080/ws`

> Mẹo kiểm tra Online 1v1 trên máy: mở 2 tab `http://localhost:8080`, cùng vào tab **Đấu Online**, Tab 1 tạo phòng lấy mã → Tab 2 nhập mã (hoặc cả 2 bấm **Ghép trận nhanh**).

## 3. Deploy lên GitHub Pages (miễn phí, tự động cập nhật)

Project đã tích hợp sẵn `.nojekyll`, `vendor/three/` và workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml).

1. Tạo một repository mới (Public) trên [GitHub](https://github.com/new) (ví dụ: `smash-arena-27`).
2. Đẩy mã nguồn từ thư mục này lên GitHub:
   ```bash
   git remote add origin https://github.com/<ten-github-cua-ban>/<ten-repo>.git
   git push -u origin main
   ```
3. Trên GitHub, vào **Settings → Pages → Build and deployment → Source** và chọn **GitHub Actions**.
4. Mỗi lần bạn `git push origin main`, GitHub Actions sẽ tự động publish phiên bản web mới tại:
   `https://<ten-github-cua-ban>.github.io/<ten-repo>/`

*(Chế độ đấu với Bot, Highlight, IRS, âm thanh và thay cầu hoạt động đầy đủ 100% trên GitHub Pages.)*

## 4. Deploy server Đấu Online 1v1 lên Render (`render.yaml`)

GitHub Pages chỉ host file tĩnh nên không chạy trực tiếp tiến trình WebSocket `server.js`. Để bật **Đấu Online 1v1** công khai trên Internet:

1. Đăng nhập [Render](https://render.com) → **New → Blueprint** và chọn chính repo GitHub của bạn (Render tự đọc file [`render.yaml`](render.yaml) với `npm install`, `npm start`, health check `/health`).
2. Sau khi deploy xong, copy URL của service (ví dụ `smash-arena-27-ws.onrender.com`).
3. Dán URL WebSocket `wss://smash-arena-27-ws.onrender.com/ws` vào ô **Cấu hình server WebSocket** trong tab **Đấu Online** của game.
4. Hoặc chia sẻ trực tiếp link có sẵn tham số `?ws=` (và `?room=` nếu muốn mời vào phòng cụ thể):
   ```
   https://<ten-github-cua-ban>.github.io/<ten-repo>/?ws=wss://smash-arena-27-ws.onrender.com/ws
   ```
   Người bấm link sẽ tự lưu và tự kết nối tới server WebSocket ngay khi mở tab **Đấu Online**.

## 5. Phím điều khiển PC

- `WASD` / phím mũi tên: di chuyển & điều hướng vòng ngắm xanh (trên điện thoại kéo la bàn **Ngắm**)
- `Space`: chạm nhanh giao ngắn / giữ vừa giao nhanh / giữ lâu giao cao (trong rally tự chuyển *Phông cầu* / *Nâng cầu*)
- `Shift`: bật nhảy đập
- `K`: *Đập cầu* / *Chặn lưới* / *Tạt cầu*
- `J`: *Tạt cầu* / *Nâng cầu* / *Đẩy sâu*
- `L`: *Bỏ nhỏ* / *Bỏ lưới* / *Kéo lưới*
- `T`: yêu cầu thay cầu khi độ mòn `< 90%`
- `H`: thư viện Highlight · `R`: xem lại pha vừa đánh · `C`: đổi camera (`TV` / `Gần` / `Ngang`) · `I`: khiếu nại IRS · `P`: tạm dừng
