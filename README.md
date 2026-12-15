# Hafo Travel

Hafo Travel giúp khách hàng tìm hiểu các tour và chương trình nghỉ dưỡng, chọn lịch khởi hành và gửi yêu cầu tư vấn. Đội ngũ vận hành dùng trang quản trị để đưa tour lên website và theo dõi từng yêu cầu từ lúc khách liên hệ đến khi có nhân viên phụ trách.

## Chức năng chính

| Người dùng         | Công việc                                                                                                                                      |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Khách hàng         | Xem hành trình và các trải nghiệm, gửi thông tin liên hệ kèm lịch khởi hành quan tâm.                                                          |
| Nhân viên tư vấn   | Tiếp nhận yêu cầu từ website hoặc tạo yêu cầu trên trang quản trị, phân công người phụ trách, cập nhật trạng thái và tra cứu hồ sơ khách hàng. |
| Nhân viên vận hành | Biên tập nội dung tour theo ngôn ngữ, quản lý hình ảnh và lịch khởi hành, xuất bản tour và cập nhật nội dung website.                          |
| Quản trị viên      | Quản lý tài khoản nhân viên, thiết lập vai trò và quyền thao tác, tra cứu nhật ký thay đổi.                                                    |

**Phạm vi đặt tour.** Khi khách gửi biểu mẫu, hệ thống ghi nhận một yêu cầu tư vấn. Lịch khởi hành đi kèm cho biết khách quan tâm đến chuyến nào. Thao tác này chưa giữ chỗ hay tạo đơn đặt tour.

## Kiến trúc hệ thống

Frontend dùng Next.js cho cả website công khai và trang quản trị. Backend gồm các ứng dụng NestJS. BFF (Backend for Frontend) tiếp nhận yêu cầu HTTP từ Next.js và gọi dịch vụ phụ trách qua gRPC.

[![Kiến trúc hệ thống từ Next.js qua BFF đến các dịch vụ NestJS, kho dữ liệu và hệ thống bên ngoài](documents/system-architecture.svg)](documents/system-architecture.svg)

[Mở sơ đồ kích thước đầy đủ](documents/system-architecture.svg)
