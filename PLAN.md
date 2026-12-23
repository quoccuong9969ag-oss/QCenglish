# Kế hoạch xây dựng QCenglish

23 thg 12, 2026 · @Trương Quốc Cường

AI thực hiện trọn QCenglish từ giai đoạn 1 đến 8 theo tài liệu này mà không hỏi lại. Mọi lựa chọn đã được khóa; tình huống chưa ghi thì áp dụng mục Quy tắc tự quyết.

## Quyết định đã khóa

| Hạng mục | Quyết định |
| --- | --- |
| Người dùng | Một người, dùng trên máy tính (Firefox, Edge, Brave) và iPhone (Safari) |
| Kho code | `QCenglish`, công khai, chạy bằng GitHub Pages |
| Kho dữ liệu | `QCenglish-data`, riêng tư, là bản lưu chính |
| Từ vựng | Oxford 3000 trước, Oxford 5000 sau, bản Anh Mỹ |
| Luyện đề | TOEIC Listening và Reading: đề mẫu ETS, cộng các đề người dùng tự nạp từ sách đã mua |
| AI | Trang web không gọi AI. AI viết code được soạn nghĩa một lần lúc dựng dữ liệu |
| Nhịp học mặc định | 8 từ mới mỗi ngày, khoảng 15 phút |
| Ngôn ngữ giao diện | Tiếng Việt |
| Người viết | Trương Quốc Cường |
| Không làm | Tài khoản, trang quản trị, thanh toán, quảng cáo, theo dõi người dùng, sửa bài viết tự động |

## Quy tắc tự quyết

| Tình huống | AI phải làm |
| --- | --- |
| Kế hoạch không ghi rõ | Chọn cách đơn giản nhất đáp ứng kiểm thử, ghi một dòng vào `DECISIONS.md`, làm tiếp |
| Hai yêu cầu mâu thuẫn | Ưu tiên theo thứ tự: không mất dữ liệu, không lộ dữ liệu, đúng kết quả, nhanh, đẹp |
| Build hoặc kiểm thử lỗi | Tìm nguyên nhân và sửa, tối đa 5 cách khác nhau. Không xóa hoặc nới kiểm thử để cho qua |
| Sau 5 cách vẫn lỗi | Chuyển phần đó sang nhánh `wip/<tên>`, ghi vào `BLOCKED.md`, làm tiếp phần không phụ thuộc |
| Nguồn tải bị lỗi | Thử lại 3 lần, rồi dùng nguồn dự phòng ở mục Nguồn dữ liệu |
| Thư viện không tương thích | Dùng bản ổn định gần nhất cùng số chính, ghi vào `DECISIONS.md` |
| Cần người dùng thao tác | Làm giao diện để thao tác sau, thử bằng dữ liệu giả, ghi vào `VIEC-CUA-BAN.md`, làm tiếp |
| Ý tưởng tính năng mới | Không làm, ghi vào `IDEAS.md` |
| Hết ngữ cảnh hoặc bị ngắt | Đọc `STATUS.md` và tiếp tục từ bước chưa đánh dấu |

AI chỉ được dừng hẳn khi `gh` chưa đăng nhập, máy không có mạng, hoặc bước tiếp theo sẽ tốn tiền hay xóa dữ liệu học thật. Khi dừng, AI ghi rõ một việc cần làm để chạy tiếp.

## Chuẩn bị một lần trước khi chạy

- [ ] Cài Git, GitHub CLI và Node.js bản LTS
- [ ] Chạy `gh auth login` bằng tài khoản GitHub của bạn
- [ ] Tạo thư mục `C:\QC` và mở AI viết code tại đó, chỉ cấp quyền trong thư mục này
- [ ] Chép ba file PDF đã tải vào `C:\QC\nguon`; nếu thiếu, AI tự tải từ trang chính thức
- [ ] Lưu tài liệu này thành `C:\QC\PLAN.md`

## Nguồn dữ liệu

Các nguồn dưới đây đều đã tải và đếm thử ngày 23/12/2026. Script dựng dữ liệu chạy trên máy, kết quả chỉ ghi vào `QCenglish-data`.

| Dữ liệu | Nguồn | Kết quả thử | Dự phòng |
| --- | --- | --- | --- |
| Oxford 3000 | [PDF Anh Mỹ](https://www.oxfordlearnersdictionaries.com/external/pdf/wordlists/oxford-3000-5000/American_Oxford_3000.pdf) | 3003 mục từ | File trong `C:\QC\nguon` |
| Oxford 5000, phần thêm | [PDF Anh Mỹ](https://www.oxfordlearnersdictionaries.com/external/pdf/wordlists/oxford-3000-5000/American_Oxford_5000.pdf) | 2000 mục từ | File trong `C:\QC\nguon` |
| Nghĩa tiếng Việt | [Wiktionary tiếng Việt, bản JSONL của Kaikki](https://kaikki.org/viwiktionary/Ti%E1%BA%BFng%20Anh/index.html), 115 MB | Có nghĩa cho 2936/2980 từ khác nhau của bộ 3000 và 1961/1997 từ của phần thêm | AI viết code tự soạn |
| Phiên âm Anh Mỹ | Gói npm `cmu-pronouncing-dictionary` | Thiếu dưới 20 mục của bộ 3000 | Phiên âm trong Wiktionary, rồi AI soạn |
| Câu ví dụ có bản dịch | [Tatoeba Anh–Việt](https://downloads.tatoeba.org/exports/per_language/vie/) | 23.277 cặp câu, phủ 2427 từ của bộ 3000 | Câu tiếng Anh của Tatoeba, AI dịch |
| Đề mẫu TOEIC | [PDF của ETS](https://www.ets.org/content/dam/ets-org/pdfs/toeic/toeic-listening-reading-sample-test.pdf) | 60 câu, có đáp án và lời thoại, không có MP3 | File trong `C:\QC\nguon` |
| Phát âm | Giọng tiếng Anh của trình duyệt | Không cần file | Ẩn nút nghe nếu máy không có giọng |

Không lấy định nghĩa, ví dụ hay âm thanh từ trang Oxford. Mỗi thẻ có nút mở trang của từ tại `https://www.oxfordlearnersdictionaries.com/us/definition/english/<từ>`. Không tìm hoặc tải sách ETS trên mạng.

## Công nghệ

| Thành phần | Lựa chọn |
| --- | --- |
| Ngôn ngữ, đóng gói | TypeScript 7, Vite 8, không dùng framework; `base` là `/QCenglish/` |
| Lịch ôn | `ts-fsrs` 5.2.3, khóa đúng phiên bản |
| Lưu trên máy | IndexedDB qua gói `idb` 8 |
| Xem PDF | `pdfjs-dist` 6, chỉ tải khi mở phòng thi |
| Sao lưu ZIP | `fflate` |
| Kiểm thử | Vitest 5 cho thuật toán, Playwright 1.66 cho giao diện |
| Chạy khi mất mạng | Service worker tự viết, chỉ lưu file của trang |
| Đưa lên mạng | GitHub Actions, Pages kiểu `workflow` |

Trang khai báo CSP với `connect-src 'self' https://api.github.com`. Quy tắc này vừa chặn lộ dữ liệu vừa bảo đảm trang không gọi được dịch vụ AI. Chỉ thêm `https://*.githubusercontent.com` nếu kiểm thử cho thấy GitHub chuyển hướng khi tải file lớn.

## Cấu trúc hai kho

```text
C:\QC\QCenglish\            (công khai)
  PLAN.md  STATUS.md  DECISIONS.md  BLOCKED.md  IDEAS.md  VIEC-CUA-BAN.md
  CHANGELOG.md  README.md  package.json  index.html
  src/core/      fsrs.ts  log.ts  exam.ts  mistakes.ts  diff.ts  stats.ts
  src/store/     local.ts  github.ts  sync.ts  backup.ts
  src/views/     today.ts  words.ts  exam.ts  listen.ts  stats.ts  settings.ts
  src/styles/    base.css
  tools/         build-words.ts  pick-senses.ts  import-ets-sample.ts  check-leak.ts
  tests/unit/    tests/e2e/    tests/fixtures/   (dữ liệu tự soạn)
  .github/workflows/deploy.yml

C:\QC\QCenglish-data\       (riêng tư)
  words/oxford.json   words/edits.json
  log/2026-12/<thiết-bị>.jsonl
  exams/<mã-đề>/exam.json   *.pdf   *.mp3
  results/<mã>.json   mistakes.json   settings.json
```

`QCenglish-data` là ngoại lệ được chứa PDF và MP3. Kho `QCenglish` không chứa file nhị phân, trừ biểu tượng của trang.

## Định dạng dữ liệu

```json
// words/oxford.json: mảng, một phần tử cho mỗi mục từ
{"id":"book-1","w":"book","note":"","pos":[["n","A1"],["v","A2"]],"lv":"A1","list":3000,
 "ipa":"/bʊk/","vi":[["n","sách"],["v","đặt chỗ trước"]],"src":"wikt",
 "ex":"I booked a room.","exvi":"Tôi đã đặt một phòng.","exsrc":"tatoeba"}

// words/edits.json: khóa là id của từ
{"book-1":{"vi":[["n","quyển sách"]],"known":true,"at":1798032000000}}

// log/2026-12/may-tinh.jsonl: chỉ ghi thêm, mỗi dòng một sự kiện
{"id":"x1","t":1798032000000,"k":"rev","w":"book-1","g":3,"dir":"en","ms":4200}
{"id":"x2","t":1798032005000,"k":"undo","of":"x1"}

// exams/<mã-đề>/exam.json
{"id":"ets-mau","title":"Đề mẫu ETS","pdf":"de.pdf","pages":[1,24],"mins":{"L":15,"R":25},
 "key":{"1":"A","2":"D"},"audio":[{"file":"p1.mp3","part":1}],
 "script":[{"q":[1],"lines":[["M","..."]]}],"scale":null}

// results/<mã>.json
{"id":"r1","exam":"ets-mau","mode":"full","t0":0,"t1":0,"ans":{"1":"A"},"flag":[2],"right":41,"total":60}
```

## Quy tắc xử lý

### Dựng kho từ

1. Rút chữ từ PDF. Bỏ dòng tiêu đề, dòng bản quyền và số trang.
2. Nối dòng cho đến khi gặp cấp độ ở cuối dòng. Các mục bị ngắt dòng cần thử riêng: `second`, `outside`, `match`, `like`, `light`, `double`, `strip`.
3. Tách từ, số phân biệt nghĩa, chú thích trong ngoặc, loại từ và cấp độ. Cấp độ áp dụng cho mọi loại từ đứng trước nó mà chưa có cấp độ.
4. Kiểm tra số mục: 3003 và 2000. Lệch thì sửa bộ đọc, không sửa con số.
5. Ghép nghĩa Wiktionary theo từ và loại từ. AI viết code đọc từng lô 200 từ, chọn tối đa 3 nghĩa thông dụng nhất, viết gọn dưới 60 ký tự, bỏ nghĩa cổ và nghĩa chuyên ngành hiếm.
6. Từ thiếu nghĩa thì AI viết code tự soạn và ghi `src` là `ai`. Lưu sau mỗi lô để chạy tiếp được khi bị ngắt.
7. Chọn câu ví dụ Tatoeba dài 4–14 từ, có chứa từ đó, ưu tiên câu có bản dịch và câu ngắn. Từ không có câu thì để trống.

### Lịch ôn

- FSRS với mức nhớ 0,9, tối đa 365 ngày, có dao động ngẫu nhiên khi chạy thật và tắt khi kiểm thử.
- Từ mới được xem trước, rồi hỏi lại sau ít nhất 2 thẻ khác. Lần trả lời đó là lượt chấm đầu tiên.
- Chiều hỏi xen kẽ: Anh–Việt lật thẻ, Việt–Anh gõ từ. Gõ sai thì gợi ý mức Quên.
- Thứ tự: thẻ đang học đến hạn, thẻ ôn đến hạn, từ mới theo cấp độ A1 đến C1.
- Ngày học tính từ 0 giờ theo giờ của máy. Từ đánh dấu đã biết không vào lịch.
- Trạng thái thẻ luôn tính lại được bằng cách chạy nhật ký theo thời gian, bỏ các lượt bị hoàn tác.

### Đồng bộ

- Mọi thao tác ghi vào IndexedDB trước, sau đó mới gửi lên GitHub.
- Gửi khi xong phiên, khi rời trang, và mỗi 5 phút nếu còn dữ liệu chưa gửi.
- Mỗi thiết bị chỉ ghi file nhật ký của mình. Khi mở trang, so mã SHA và chỉ tải file đã đổi.
- Với file dùng chung, GitHub báo xung đột thì tải lại, gộp theo từng mục, giữ bản có `at` mới hơn, rồi gửi lại tối đa 5 lần.
- Mất mạng hoặc mã truy cập hết hạn thì vẫn học được. Trang hiện số lượt chưa gửi.
- Chỉ xóa bản tạm khi GitHub đã xác nhận nhận đủ.

### Phòng thi

- Nạp đề bằng cách kéo thả PDF, MP3 và dán đáp án. Chấp nhận `1A 2C`, `1. A` hoặc chuỗi 200 chữ cái; báo rõ câu thiếu hoặc trùng.
- Mỗi file dưới 100 MB, theo [giới hạn của GitHub API](https://docs.github.com/en/rest/repos/contents).
- Chỉ hiện các trang trong `pages`, để không lộ đáp án và lời thoại ở cuối file.
- Đề đủ có Listening 45 phút và Reading 75 phút. Khi thi, MP3 không tua được; khi luyện, tua được.
- Đề không có MP3 nhưng có lời thoại thì đọc bằng giọng của trình duyệt.
- Lưu bài làm sau mỗi lần chọn. Tải lại trang thì làm tiếp, đồng hồ vẫn tính thời gian thật.
- Chỉ hiện điểm quy đổi khi đề có bảng `scale`. Không có thì hiện số câu đúng, không ước lượng.

Đề đủ chia Part theo [cấu trúc TOEIC chính thức](https://www.iibc-global.org/english/toeic/test/lr/about/format.html):

| Part | Dạng câu | Câu số |
| --- | --- | --- |
| 1 | Mô tả tranh | 1–6 |
| 2 | Hỏi – đáp | 7–31 |
| 3 | Hội thoại | 32–70 |
| 4 | Bài nói | 71–100 |
| 5 | Hoàn thành câu | 101–130 |
| 6 | Hoàn thành đoạn văn | 131–146 |
| 7 | Đọc hiểu | 147–200 |

Câu sai vào sổ lỗi, quay lại sau 3, 7 và 21 ngày. Làm đúng ba lần liên tiếp thì ra khỏi sổ; làm sai thì về mốc 3 ngày.

## Màn hình

| Màn hình | Phải có | Khi trống hoặc lỗi |
| --- | --- | --- |
| Hôm nay | Thẻ học ngay khi mở, số thẻ còn lại, nút hoàn tác, câu sai đến hạn | Báo đã xong và giờ thẻ tiếp theo |
| Từ vựng | Tìm, lọc theo cấp độ và trạng thái, sửa nghĩa, sàng từ đã biết, nút mở Oxford | Hướng dẫn kết nối kho dữ liệu |
| Phòng thi | Danh sách đề, nạp đề, thi đủ, luyện từng Part, PDF cạnh phiếu trả lời | Nút nạp đề đầu tiên |
| Nghe chép | Nghe từ hoặc câu, 4 tốc độ, so từng từ | Báo máy không có giọng tiếng Anh |
| Thống kê | Chuỗi ngày, tỷ lệ nhớ 30 ngày, đúng theo Part, lịch sử bài thi | Ghi rõ cần thêm bao nhiêu dữ liệu |
| Cài đặt | Mã truy cập, tên thiết bị, số từ mới, sao lưu, khôi phục, phiên bản | Báo đúng nguyên nhân: sai mã, hết hạn hoặc mất mạng |

Trên điện thoại, phiếu trả lời và PDF là hai thẻ chuyển qua lại. Nút bấm cao ít nhất 44 px, chữ ít nhất 16 px, có chế độ tối, dùng được bằng bàn phím.

## Lộ trình

AI tự chuyển giai đoạn khi mọi kiểm thử của giai đoạn đó đạt. Không giai đoạn nào chờ người dùng.

| Giai đoạn | Việc AI làm, theo thứ tự | Kiểm thử phải đạt | Bản |
| --- | --- | --- | --- |
| 1. Khung | Tạo hai kho bằng `gh`; dựng dự án; 6 màn hình trống; CSP; `check-leak`; bật Pages và Actions | Trang trên Pages trả mã 200; không tràn ngang ở 375 px; không lỗi console | v0.1.0 |
| 2. Lưu và đồng bộ | IndexedDB; nhật ký; lớp GitHub; gộp xung đột; màn hình Cài đặt; sao lưu ZIP | Hai thiết bị giả lập cùng ghi không mất dòng nào; mất mạng rồi có lại vẫn đủ; khôi phục ZIP cho dữ liệu giống hệt | v0.2.0 |
| 3. Kho từ | `build-words`; chọn nghĩa bộ 3000; đẩy lên kho dữ liệu; màn hình Từ vựng | Đủ 3003 mục; mọi mục có nghĩa và cấp độ; ít nhất 99% có phiên âm; tìm kiếm dưới 100 ms | v0.3.0 |
| 4. Học từ | FSRS; thẻ hai chiều; hoàn tác; sàng từ đã biết; màn hình Hôm nay | Thẻ mới chấm Nhớ cho độ bền 2,3065, độ khó 2,1181, hẹn 10 phút; chạy lại nhật ký cho cùng trạng thái; tải lại trang không mất lượt | v0.4.0 |
| 5. Phòng thi | Nạp đề; PDF; đồng hồ; âm thanh; chấm; nạp đề mẫu ETS và lời thoại | Đọc đủ 60 đáp án; điền đúng hết được 60/60; điền sai hết được 0/60; hết giờ tự nộp; tải lại giữa bài vẫn còn | v0.5.0 |
| 6. Sổ lỗi, thống kê | Câu sai; lịch 3, 7, 21 ngày; lý do sai; biểu đồ | Số liệu khớp phép tính tay trên bộ dữ liệu mẫu | v0.6.0 |
| 7. Nghe chép | Đọc từ và câu; tốc độ; so từng từ | So đúng khi thiếu, thừa và sai từ; không có giọng thì ẩn nút | v0.7.0 |
| 8. Hoàn thiện | Chạy khi mất mạng; 2000 từ thêm; tối ưu; hướng dẫn; kiểm tra toàn bộ | Mở lại khi mất mạng; JS lần tải đầu dưới 200 KB nén, chưa tính PDF.js; chuyển thẻ dưới 100 ms khi giảm CPU 4 lần; chạy trên Firefox, Chromium, WebKit | v1.0.0 |

## Quy trình cho mỗi giai đoạn

1. Đọc `STATUS.md` và phần liên quan trong `PLAN.md`; chỉ mở file cần sửa.
2. Kiểm tra Git, giữ nguyên thay đổi đang có.
3. Viết kiểm thử trước cho thuật toán, sau đó viết code.
4. Chạy build, kiểm thử đơn vị, kiểm thử giao diện và `check-leak`.
5. Tăng phiên bản: tính năng là MINOR, sửa lỗi là PATCH. Ghi `CHANGELOG.md` bằng tiếng Việt.
6. Commit, tạo tag `vX.Y.Z`, push. Không force-push, không viết lại lịch sử.
7. Đợi Actions xong, mở trang thật kiểm tra nhanh, tạo GitHub Release rồi xác minh.
8. Cập nhật `STATUS.md`, xóa file tạm, sang giai đoạn sau.

`check-leak` chặn push nếu kho code có file PDF, MP3, chuỗi giống mã truy cập GitHub, file từ `QCenglish-data`, hoặc danh sách từ trên 50 mục trùng Oxford.

Kiểm thử đồng bộ dùng máy chủ GitHub giả. Kiểm thử với kho thật dùng mã của `gh` trong bộ nhớ, ghi vào nhánh `test` của kho dữ liệu rồi xóa nhánh đó; không ghi mã ra file hay màn hình.

## Câu lệnh giao cho AI

**Chạy toàn bộ**

```text
Đọc C:\QC\PLAN.md và xây dựng QCenglish từ giai đoạn 1 đến 8, phát hành v1.0.0.

Làm việc hoàn toàn tự động. Không hỏi tôi, không chờ xác nhận, tự chuyển giai đoạn.
Gặp điều chưa ghi thì theo mục "Quy tắc tự quyết". Tôi đã đồng ý trước cho việc tạo kho
QCenglish công khai, kho QCenglish-data riêng tư, bật GitHub Pages, commit, push, tạo tag
và Release trong hai kho này.

Cấm:
- Đưa nội dung Oxford, ETS, dữ liệu học hoặc mã truy cập vào kho công khai.
- Cho trang web gọi dịch vụ AI.
- Đụng tới kho GitHub khác hoặc file ngoài C:\QC.
- Bỏ, sửa nhẹ hay bỏ qua kiểm thử để cho đạt.

Tiết kiệm token: không in lại file dài, không giải thích từng bước.
Khi xong, chỉ báo: địa chỉ trang, phiên bản, mục trong BLOCKED.md và VIEC-CUA-BAN.md.
```

**Chạy tiếp khi bị ngắt**

```text
Đọc C:\QC\QCenglish\STATUS.md và làm tiếp PLAN.md đến v1.0.0, vẫn theo chế độ tự động.
```

**Sửa lỗi sau này**

```text
Lỗi: <mô tả>. Thiết bị và trình duyệt: <...>.
Tự tái hiện bằng kiểm thử, sửa đúng nguyên nhân, phát hành bản PATCH theo quy trình trong PLAN.md. Không hỏi lại.
```

## Rủi ro đã có cách xử lý

| Rủi ro | Cách xử lý trong kế hoạch |
| --- | --- |
| Lộ nội dung có bản quyền | Hai kho tách biệt, `check-leak` chặn trước khi push |
| Lộ mã truy cập | Mã chỉ có quyền Contents trên một kho, có hạn dùng, chỉ lưu trong trình duyệt |
| Nghĩa từ chưa chuẩn | Ghi rõ nguồn nghĩa trên thẻ, sửa được ngay khi học, có nút đối chiếu Oxford |
| Safari xóa dữ liệu tạm | Gửi lên GitHub cuối mỗi phiên, báo số lượt chưa gửi |
| 3000 từ là nhiều | Sàng từ đã biết trước; nếu học hết với 8 từ mỗi ngày thì mất khoảng 375 ngày |
| AI bị ngắt giữa chừng | `STATUS.md` ghi từng bước, việc chọn nghĩa lưu theo lô |

## Việc của bạn sau khi AI xong

Ba việc này cần tài khoản hoặc sách của bạn, nên AI không làm thay và cũng không chờ.

- [ ] Tạo mã truy cập GitHub loại fine-grained, chỉ chọn kho `QCenglish-data`, quyền Contents đọc và ghi, rồi dán vào màn hình Cài đặt trên từng thiết bị
- [ ] Nạp đề từ sách ETS đã mua: PDF, MP3, đáp án và bảng quy đổi điểm
- [ ] Đọc điều khoản sử dụng của Oxford cho hai danh sách từ
