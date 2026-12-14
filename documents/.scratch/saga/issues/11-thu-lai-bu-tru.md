# 11: Thử lại bước bù bị lỗi

**What to build:** Người vận hành có thể yêu cầu thực hiện lại đúng hành động bù đã xác nhận thất bại sau khi hết số lượt tự thử. [Spec Saga](../../../specs/saga.md)

**Blocked by:** [06. Thử lại an toàn](06-thu-lai-an-toan.md), [07. Bù trừ khi thất bại](07-bu-tru-khi-that-bai.md)

**Status:** resolved

- [x] Bước bù an toàn gặp lỗi tạm thời được thử với khoảng chờ tăng dần, tối đa ba lần tính cả lần đầu theo mặc định. Giới hạn riêng và thời hạn của bước có hiệu lực.
- [x] Các lần thử lại giữ nguyên khóa bù, khác khóa bước tiến. Thao tác thiếu bảo đảm an toàn không được phát lại tự động.
- [x] Khi hết lượt, truy vấn chỉ ra bước bù cần can thiệp. Khởi động lại vẫn giữ tiến độ và không tự cấp thêm lượt.
- [x] Yêu cầu nội bộ có người thực hiện và lý do cho phép thử lại đúng bước đã xác nhận lỗi. Khi thành công, chỉ bù tiếp phần còn lại. Lưu người thực hiện, thời điểm và lý do.
- [x] Từ chối yêu cầu cũ khi bước đã hoàn tất. Kiểm tra số tác động và tiến độ qua `@common/saga` trên PostgreSQL và MongoDB thật.
