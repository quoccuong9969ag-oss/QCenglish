# QCenglish

Trang học tiếng Anh cá nhân: học từ theo lịch ôn FSRS, luyện đề TOEIC, nghe chép.

Trang: https://quoccuong9969ag-oss.github.io/QCenglish/

Kho này chỉ có code. Kho từ, đề thi và nhật ký học nằm trong một kho riêng tư; trang đọc và ghi kho đó bằng mã truy cập mà người dùng dán vào màn hình Cài đặt. Trang không gọi dịch vụ AI và không theo dõi người dùng.

## Chạy trên máy

```sh
npm ci
npm run dev        # mở trang để sửa
npm run check      # check-leak, build, kiểm thử đơn vị và giao diện
```

Lần đầu chạy kiểm thử giao diện cần `npx playwright install`.

## Dựng dữ liệu

Kết quả chỉ ghi vào kho dữ liệu, không bao giờ vào kho này.

```sh
node tools/build-words.ts <oxford-3000.pdf> <oxford-5000.pdf> <kho-dữ-liệu>
node tools/import-ets-sample.ts <đề-mẫu-ets.pdf> <kho-dữ-liệu>
```

## Tài liệu

`PLAN.md` kế hoạch, `STATUS.md` tình trạng, `DECISIONS.md` các lựa chọn khi làm, `VIEC-CUA-BAN.md` việc cần người dùng làm.
