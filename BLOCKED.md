# Đang bị chặn

- Kiểm thử ghi vào kho dữ liệu thật: máy đám mây không cho gọi API ghi file của GitHub. Đã thử đọc từ kho thật và đạt; phần ghi mới chỉ thử với máy chủ GitHub giả.
- Mở trang thật từ máy đám mây: mạng ở đó chặn `github.io`. GitHub báo đã đưa trang lên thành công; cùng bản dựng đó đã qua kiểm thử trên Chromium, Firefox và WebKit.
- Tạo tag và GitHub Release: máy đám mây bị từ chối cả hai (HTTP 403). Bản 1.0.0 đã ở nhánh `main` (commit `aab266a`), cách tạo Release nằm trong VIEC-CUA-BAN.md.
