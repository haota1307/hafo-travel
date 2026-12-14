# 13: Theo dõi và dọn lịch sử

**What to build:** Người vận hành tra cứu được tiến độ và dấu vết can thiệp mà không đưa nội dung nghiệp vụ vào log. Lịch sử và khóa chống trùng được dọn theo thời hạn của từng quy trình đã kết thúc. [Spec Saga](../../../specs/saga.md)

**Blocked by:** [03. Chống khởi tạo trùng](03-chong-khoi-tao-trung.md), [10. Đối soát kết quả chưa rõ](10-doi-soat-ket-qua-chua-ro.md), [11. Thử lại bước bù bị lỗi](11-thu-lai-bu-tru.md)

**Status:** resolved

- [x] Tra cứu theo mã lần chạy cho biết phiên bản, bước, trạng thái, số lượt thử, thời hạn và nguyên nhân dừng nếu có. Các lần can thiệp giữ người thực hiện, thời điểm và lý do.
- [x] Log có mã Saga, bước và trạng thái. Dùng giá trị nhận diện trong đầu vào và kết quả mô phỏng để xác nhận chúng không xuất hiện trong log thành công, lỗi hoặc đối soát.
- [x] Trước mốc 30 ngày kể từ lúc kết thúc, lịch sử và khóa vẫn có hiệu lực. Chạy dọn khi đến hạn thì lịch sử hết hạn được loại bỏ và khóa cũ không còn trả về lần chạy đã dọn. Kiểm tra thêm thời hạn tùy chỉnh.
- [x] Chạy dọn khi quy trình đã tồn tại lâu hơn thời hạn nhưng vẫn đang chạy, đang chờ tín hiệu, chờ đối soát hoặc cần thử lại bước bù. Tiến độ và khóa của các trường hợp này được giữ nguyên.
- [x] Kiểm chứng bằng đồng hồ kiểm thử qua `@common/saga` trên PostgreSQL và MongoDB thật. Không thay đổi thời hạn lưu khóa của các thao tác tạo mới hiện có.
