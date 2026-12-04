# Làm tính năng theo spec

Áp dụng khi thêm tính năng hoặc đổi hành vi nghiệp vụ. Với chỉnh sửa nhỏ như đổi chữ, màu badge hoặc khoảng cách, agent chính tự xử lý, trừ khi người dùng yêu cầu spec hoặc subagent.

1. **Viết spec.** Đọc source và tài liệu luồng liên quan. Cập nhật spec hiện có hoặc tạo `documents/specs/<ten-tinh-nang>.md` theo [mẫu spec](TEMPLATE.md). Ghi hành vi mong muốn và tiêu chí nghiệm thu trước khi triển khai.
2. **Làm rõ nghiệp vụ.** Hỏi người dùng về những quyết định còn mở có ảnh hưởng đến kết quả. Ghi câu trả lời vào hành vi và tiêu chí tương ứng.
3. **Lập plan khi được yêu cầu.** Nêu cách triển khai, contract bị ảnh hưởng và các phần phụ thuộc nhau.
4. **Chọn cách điều phối.** Dùng lựa chọn người dùng đã nêu cho tính năng. Nếu chưa có, agent chính hỏi một lần trước khi giao việc, đưa phương án tự làm hoặc dùng subagent và giải thích đề xuất. Với phương án dùng subagent, nêu số lượng, phần việc và model cho từng agent. Người dùng có thể chọn cùng model với agent chính hoặc một model khác có trong phiên.
5. **Triển khai.** Chỉ khởi chạy subagent sau khi người dùng chọn. Chốt contract chung trước khi giao các phần phụ thuộc vào contract và phân rõ phạm vi file mỗi agent được sửa. Nếu người dùng đổi yêu cầu, cập nhật spec cùng thay đổi tương ứng.
6. **Nghiệm thu.** Agent chính tích hợp kết quả, rà diff và đối chiếu từng tiêu chí nghiệm thu với luồng hoàn chỉnh.
