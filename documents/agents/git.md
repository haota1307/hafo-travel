# Quy trình Git

## Làm việc ở local

1. Kiểm tra nhánh hiện tại, các worktree và thay đổi chưa commit. Giữ nguyên phần việc của người dùng.
2. Tại thư mục dự án gốc, tạo và checkout `feat/<tính-năng>` từ `main` local. Dùng tên file spec bỏ đuôi `.md`. Khi tiếp tục công việc, dùng lại nhánh đã có.
3. Nếu cần tách việc, tạo `ticket/<tính-năng>/<NN>` từ nhánh tính năng. Giữ số thứ tự trong [tên file ticket](issue-tracker.md), kể cả số 0 đầu. Chỉ dùng worktree phụ cho ticket cần làm riêng. Giữ nhánh tính năng ở thư mục gốc.

## Tích hợp ticket và bàn giao

1. **Giữ thay đổi chưa stage.** Mặc định agent và subagent không stage, commit hay push, kể cả khi hoàn thành ticket, sửa lỗi sau review hoặc cập nhật tài liệu. Giữ nguyên phần người dùng đã stage từ trước.
2. **Gộp nội dung vào thư mục gốc.** Khi làm tuần tự, có thể sửa trực tiếp trên `feat/<tính-năng>`. Khi dùng worktree riêng, chuyển các thay đổi của ticket vào thư mục đang checkout nhánh tính năng, gồm cả file mới, file sửa và file xóa. Tích hợp lần lượt, xử lý xung đột và giữ nguyên công việc khác. Nhánh ticket không tự nhận thay đổi chưa commit từ thư mục gốc nên cần đồng bộ phần phụ thuộc trước khi làm.
3. **Kiểm tra và dọn ticket.** Đối chiếu nội dung từng ticket trong thư mục gốc, chạy kiểm tra phù hợp rồi đánh dấu hoàn thành. Sau khi xác nhận không còn phần việc riêng cần giữ, dọn thay đổi tạm đã chuyển, gỡ worktree tạm và xóa nhánh ticket local. Không dựa riêng vào lịch sử commit để xác nhận đã tích hợp.
4. **Bàn giao để review.** Dùng `git diff --merge-base main` để xem thay đổi ở file đã được Git theo dõi và `git status --short -uall` để liệt kê cả file mới. Kiểm tra nội dung file mới khi review. Để toàn bộ phần việc của agent trong **Changes** của thư mục gốc, đang checkout `feat/<tính-năng>`. Báo kết quả và dừng tại đây.

Chạy `git branch` trước khi bàn giao. Chỉ giữ hai nhánh local là `main` và `feat/<tính-năng>`. Dọn các nhánh local cũ đã tích hợp, kể cả `dev`. Nếu còn công việc chưa tích hợp hoặc worktree đang dùng nhánh, bảo toàn công việc đó và báo rõ ngoại lệ. Không xóa nhánh remote.

## Sau khi bàn giao

Người dùng kiểm tra trên nhánh tính năng, tự stage, commit và push khi đồng ý, rồi thực hiện các bước merge vào `dev` và `main`. Thay đổi chưa commit nằm trong thư mục làm việc và có thể đi theo khi chuyển nhánh.

- Chỉ commit khi người dùng yêu cầu rõ. Chỉ push khi được yêu cầu riêng và đúng nhánh được chỉ định. Không commit trực tiếp vào `main` hoặc `dev`.
- Nếu người dùng giao riêng bước tích hợp vào `dev`, squash merge nhánh tính năng thành một commit theo mẫu `feat(<tính-năng>): <mô tả>`. Merge `dev` vào `main` cần yêu cầu riêng và giữ nguyên các commit tính năng.
