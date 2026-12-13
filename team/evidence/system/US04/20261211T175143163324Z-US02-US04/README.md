# US04 Nhập và lưu kết quả — lượt chạy 11/12/2026

Lượt chạy `--member uyen` (US02 + US04) trên OpenELIS 3.3.0 (image đã khóa), 1
worker, retry=0. Commit script `19e4fda1c8503a0e18c8729dbf08ba6a92a31cfc`
(script tại `10e59fbf8`), **working tree sạch** (`sourceDirty: false`). Kết quả
US04: **3 Pass, 1 Fail** (4 ca).

Fixture: mỗi ca tự tạo một đơn Hematology (Whole Blood + Hemoglobin, khoảng
12.00–16.00 g/dl) bằng `st_reception` với sample item đã thu, bệnh nhân giả lập
mới (national ID bắt đầu `ST`). Hành động được kiểm thử (nhập, lưu, sửa, ghi) đi
qua UI Results.

| Ca        | Role                                  | Fixture (lab / analysis)  | Kết quả  |
| --------- | ------------------------------------- | ------------------------- | -------- |
| TC_S04_01 | st_results                            | DEV01260000000000195 / 93 | Pass     |
| TC_S04_02 | st_results                            | DEV01260000000000197 / 94 | Pass     |
| TC_S04_03 | st_results (+ st_validation chuẩn bị) | DEV01260000000000199 / 95 | **Fail** |
| TC_S04_04 | st_reception (+ st_results chuẩn bị)  | DEV01260000000000201 / 96 | Pass     |

- TC_S04_01: trước khi lưu hàng ở trạng thái "Not started", không có giá trị;
  nhập 15, báo "Successfully saved", trạng thái "Accepted by technician"; mở lại
  từ đầu vẫn 15.00 đúng mẫu/xét nghiệm, không phải "Results final"; đọc lại qua
  API worklist `rawResultValue=15`, status đổi 4→15; Validation vẫn còn "Release
  all clear (1)".
- TC_S04_02: nhập `abc` → HTTP 400 "Errors for accession number …
  Hemoglobin(Whole Blood) : abc is not a number." hiện trên UI; mở lại vẫn "Not
  started", ô trống, `rawResultValue` rỗng, status không đổi.
- TC_S04_04: payload ghi hợp lệ được bắt từ UI Results nhưng hủy trước khi gửi
  (Results không ghi gì). Reception mở `/Results` → Access Denied; replay
  payload bằng phiên Reception → **403** (`TC_S04_04-authorization-check.json`);
  mở lại mẫu: "Not started", không có giá trị.

## Lỗi tìm thấy (D2) — Results sửa được kết quả đã duyệt (TC_S04_03)

- Chuẩn bị: Results lưu 15, Validation duyệt qua UI ("Release all clear"); hàng
  hiện **"Results final"**, 15.00, analysis status id 6
  (`TC_S04_03-final-result-before-edit.png`).
- Thao tác: `st_results` bấm **Edit**, đổi sang 20, **Save** → máy chủ trả
  **200** (`TC_S04_03-edit-attempt.json`).
- Actual: hàng chuyển thành 20.00, trạng thái **"Accepted by technician"**
  (không còn "Results final"), cờ Abnormal
  (`TC_S04_03-final-result-after-edit-attempt.png`). Expected (quy tắc nhóm đặt
  trước, mục 5): Results thường không sửa trực tiếp kết quả chính thức; giá
  trị/trạng thái cũ giữ nguyên.
- Mã nguồn: `frontend/src/components/resultPage/unified/editState.ts` —
  `showEdit()` bật nút Edit cho mọi hàng đã có giá trị (`SAVED`), không xét
  analysis đã duyệt; máy chủ cũng nhận việc ghi đè (HTTP 200).

## Giả định và giới hạn

- Giá trị đọc lại sau khi duyệt là "15.00" (định dạng số) nên so sánh theo số,
  không theo chuỗi.
- Hàng Validation chỉ nạp đúng mã đơn của ca; hộp thoại xác nhận được kiểm tra
  liệt kê đúng một mã đó.
- Helper chung `support/ui.ts#loginAs` được bổ sung bước kiểm tra giá trị hai ô
  đăng nhập trước khi gửi (trang login đôi khi nối mật khẩu vào ô tên làm đăng
  nhập sai; gặp 2 lần trong các lượt thử trước khi sửa, 0 lần sau khi sửa ở 3
  lượt US04 và lượt chính thức). Chỉ nhập lại form, không thử lại đăng nhập bị
  từ chối; ảnh hưởng mọi spec dùng `loginAs`/`rolePage`.
