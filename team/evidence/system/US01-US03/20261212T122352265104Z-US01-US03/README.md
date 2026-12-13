# System Test US01, US03 — lượt 20261212T122352265104Z-US01-US03

- Commit script: `e99d7846877c745f0fd4f04d9148db49fa81e867`; source dirty:
  `False`.
- Verdict runner: **PASS**; 7/7 test pass; skipped 0, flaky 0; retry=0, một
  worker.
- Runtime: published OpenELIS 3.3.0 images; not a deployment of group Java
  changes; imageLockSha256
  `81fc3b5fd1763b08ddd9e27ea2fb5c22194649482b2c17c00a0b5c7b618eb1bf`.

| Mã ca     | Kết quả | Ảnh                                                                        |
| --------- | ------- | -------------------------------------------------------------------------- |
| TC_S01_01 | passed  | TC_S01_01-panel-found-in-list.png, TC_S01_01-panel-edited-after-reload.png |
| TC_S01_02 | passed  | TC_S01_02-missing-panel-name.png                                           |
| TC_S01_03 | passed  | TC_S01_03-reception-admin-url-denied.png                                   |
| TC_S03_01 | passed  | TC_S03_01-persisted-order-reopened.png                                     |
| TC_S03_02 | passed  | TC_S03_02-missing-required-patient.png                                     |
| TC_S03_03 | passed  | TC_S03_03-unknown-order.png                                                |
| TC_S03_04 | passed  | TC_S03_04-reports-intake-denied.png                                        |

Mỗi thư mục US có `cases.json`: mã ca, file/dòng script, kết quả, ID fixture do
ca tạo (`fixture`), kết quả kiểm tra phụ (`checks`, ví dụ mã HTTP khi bị từ
chối) và tên ảnh. Không chứa mật khẩu, cookie, trace hay HTML report. Dữ liệu
giả lập (tiền tố ST) còn trên DB local.
