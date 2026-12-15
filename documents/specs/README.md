# Làm tính năng theo spec

Áp dụng khi thêm tính năng hoặc đổi hành vi nghiệp vụ. Với chỉnh sửa nhỏ như đổi chữ, màu badge hoặc khoảng cách, agent chính tự xử lý, trừ khi người dùng yêu cầu spec hoặc subagent.

1. **Viết spec.** Đọc source và tài liệu luồng liên quan. Cập nhật spec hiện có hoặc tạo `documents/specs/<ten-tinh-nang>.md` theo [mẫu spec](TEMPLATE.md). Ghi hành vi mong muốn và tiêu chí nghiệm thu trước khi triển khai.
2. **Làm rõ nghiệp vụ.** Hỏi người dùng về những quyết định còn mở có ảnh hưởng đến kết quả. Ghi câu trả lời vào hành vi và tiêu chí tương ứng.
3. **Lập plan khi được yêu cầu.** Nêu cách triển khai, contract bị ảnh hưởng và các phần phụ thuộc nhau.
4. **Chọn cách điều phối.** Dùng lựa chọn người dùng đã nêu cho tính năng. Nếu chưa có, agent chính hỏi một lần trước khi giao việc, đưa phương án tự làm hoặc dùng subagent và giải thích đề xuất. Với phương án dùng subagent, nêu số lượng, phần việc và model cho từng agent. Người dùng có thể chọn cùng model với agent chính hoặc một model khác có trong phiên.
5. **Triển khai.** Tại thư mục dự án gốc, tạo nhánh tính năng từ `main` local. Khi cần, tách nhánh ticket từ nhánh tính năng theo [quy trình Git](../agents/git.md). Chỉ khởi chạy subagent sau khi người dùng chọn. Chốt contract chung trước khi giao các phần phụ thuộc vào contract và phân rõ phạm vi file mỗi agent được sửa. Nếu người dùng đổi yêu cầu, cập nhật spec cùng thay đổi tương ứng.
6. **Nghiệm thu.** Agent chính tích hợp kết quả, rà diff so với `main` local và đối chiếu từng tiêu chí nghiệm thu với luồng hoàn chỉnh. Dọn worktree tạm và xóa nhánh ticket đã tích hợp theo [quy trình Git](../agents/git.md). Kiểm tra local chỉ còn `main` và nhánh `feat/<tính-năng>` đang checkout ở thư mục gốc, rồi báo kết quả. Để thay đổi của agent trong Changes, chưa stage và chưa commit. Người dùng review rồi tự commit, push và merge.

## Dùng skill trong quy trình

- `grill-with-docs` giúp chốt các câu hỏi nghiệp vụ còn mở. `to-spec` ghi các quyết định đã thống nhất vào spec theo mẫu của dự án.
- Dùng `to-tickets` khi người dùng yêu cầu chia việc. Mỗi ticket mô tả một phần hành vi có thể nghiệm thu và ghi rõ ticket nào cần hoàn tất trước. Xem [quy ước lưu spec và ticket](../agents/issue-tracker.md).
- Dùng `implement` để triển khai từ spec hoặc ticket. Khi người dùng đã chọn cách điều phối bằng subagent, có thể dùng `implement-spec` cho cả nhóm ticket. Khi tự triển khai, agent chính tự rà quy ước code và tiêu chí nghiệm thu. Áp dụng TDD cho hành vi cần kiểm thử trong phạm vi thay đổi.
