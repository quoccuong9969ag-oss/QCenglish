# Quyết định khi làm

- Làm trên máy đám mây thay cho `C:\QC`; mỗi đợt vào `main` qua một pull request.
- Các giai đoạn 1, 2, 4, 5, 6, 7 đi chung một đợt và phát hành thành v0.7.0; giai đoạn 3 và 8 thành v1.0.0. Mọi kiểm thử của từng giai đoạn vẫn giữ.
- Kaikki và Tatoeba bị mạng đám mây chặn, nên nghĩa, câu ví dụ và bản dịch do AI viết code soạn, ghi `src` và `exsrc` là `ai`.
- FSRS có thể hẹn 366–367 ngày do ts-fsrs cộng thêm để tách mức Khó, Nhớ, Dễ; trang tự cắt về 365.
- Thẻ ôn đến hạn trong ngày được hỏi từ 0 giờ; thẻ đang học đợi đúng giờ hẹn.
- Hai lượt sửa cùng mốc thời gian trong file dùng chung: chọn cố định theo nội dung để mọi máy ra cùng kết quả.
- Khôi phục ZIP là gộp, không xóa dữ liệu mới hơn đang có.
- `results/<mã>.json` có thêm `qs` (các câu trong lượt làm) và `part`; `exam.json` dùng người đọc `P` trong `script` cho khoảng nghỉ tính bằng giây.
- PDF.js dùng bản `legacy` để chạy được trên Safari cũ hơn.
- So bài chép: sai một từ tính nhẹ hơn thiếu cộng thừa, và không bỏ qua từ đúng để giảm số lỗi.
- Khi thi cả đề, sang Reading rồi thì Listening khóa, như thi thật.
- Phiên âm lấy từ từ điển CMU đổi sang IPA; khoảng 90 từ có nhiều cách đọc (lead, wind, close…) được ghi tay ở cột cuối của file nghĩa.
