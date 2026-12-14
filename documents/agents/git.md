# Quy trình Git

## Tạo nhánh

Kiểm tra nhánh hiện tại và các thay đổi chưa commit trước khi triển khai. Giữ nguyên phần việc của người dùng. Nếu cần tách công việc, dùng worktree riêng.

- `main` lưu phiên bản ổn định. `dev` tích hợp các tính năng đã hoàn tất. Khi khởi tạo quy trình, tạo `dev` từ `main` nếu chưa có. Nếu remote đã có `dev`, tạo nhánh local theo dõi nhánh đó.
- Tạo `feat/<tính-năng>` từ `dev` cho mỗi spec. Dùng tên file spec bỏ đuôi `.md`. Nếu spec chưa chia ticket, triển khai trực tiếp trên nhánh tính năng.
- Tạo `ticket/<tính-năng>/<NN>` từ nhánh tính năng khi ticket đủ điều kiện triển khai. Giữ số thứ tự trong [tên file ticket](issue-tracker.md), kể cả số 0 đầu. Khi tiếp tục công việc, dùng lại nhánh đã có.

## Commit và tích hợp

1. **Ticket → tính năng.** Agent được tự commit phần việc của ticket theo mẫu `feat(<tính-năng>/<NN>): <mô tả>`. Sau khi kiểm tra và nghiệm thu, squash merge từng ticket vào nhánh tính năng thành một commit cùng mẫu. Nếu nhiều ticket chạy song song, tích hợp lần lượt và kiểm tra kết quả trên phiên bản mới nhất của nhánh tính năng.
2. **Tính năng → dev.** Sau khi rà soát toàn bộ spec, báo kết quả và tên nhánh cho người dùng. Chỉ khi người dùng yêu cầu, squash merge tính năng vào `dev` thành một commit theo mẫu `feat(<tính-năng>): <mô tả>`. Dùng mẫu này cả khi làm trực tiếp trên nhánh tính năng chưa chia ticket.
3. **Dev → main.** Chỉ khi người dùng yêu cầu, merge `dev` vào `main` và giữ nguyên các commit tính năng. Không squash ở bước này.

Ví dụ với spec `tour-quotes.md` và ticket `26-chuyen-doi-phuong-an.md`

| Nhánh nhận         | Commit sau khi tích hợp                              |
| ------------------ | ---------------------------------------------------- |
| `feat/tour-quotes` | `feat(tour-quotes/26): bổ sung chuyển đổi phương án` |
| `dev`              | `feat(tour-quotes): bổ sung tính năng báo giá tour`  |
| `main`             | Giữ commit tính năng từ `dev`                        |

## Quyền của agent

- Không commit trực tiếp vào `main` hoặc `dev`. Chỉ tạo commit tích hợp trên hai nhánh này trong bước merge đã được yêu cầu.
- Chỉ push khi người dùng yêu cầu và chỉ push đúng nhánh được chỉ định. Yêu cầu commit hoặc merge không bao gồm quyền push.
- Chỉ xóa nhánh ticket hoặc tính năng sau khi xác nhận đã tích hợp thành công và không còn thay đổi cần giữ. Giữ nhánh tính năng nếu cần tra cứu lịch sử từng ticket sau khi squash vào `dev`.
