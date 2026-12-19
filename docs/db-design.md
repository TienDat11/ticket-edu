# Thiết kế Cơ sở dữ liệu (PostgreSQL 18 & Prisma 7)

Tài liệu này đặc tả lược đồ cơ sở dữ liệu vật lý của **TicketFlow Edu** trên **PostgreSQL 18** (`postgres:18-alpine`), được quản lý qua **Prisma 7.10** (`@prisma/adapter-pg` + `pg.Pool`) tại `apps/api/prisma/schema.prisma`, cùng hai migration thực tế `0001_init` và `0002_audit_guard` và kịch bản khởi tạo role `infra/postgres/10-ai-reader.sh`.

---

## 1. Triết lý lưu trữ và kết nối

1. **Một hệ quản trị giao dịch duy nhất trong MVP**: Toàn bộ dữ liệu học phần, bài tập, làm việc nhóm, minh chứng, chấm điểm, kho học liệu ẩn danh và nhật ký kiểm toán nằm chung trên một cụm PostgreSQL 18 để đảm bảo tính nguyên tử ACID khi ghi dữ liệu nghiệp vụ kèm dòng `audit_log` trong cùng giao dịch (`prisma.$transaction`).
2. **Quản lý kết nối chặt chẽ (`PrismaService`)**:
   - Sử dụng driver adapter `@prisma/adapter-pg` với `max = DB_POOL_MAX` (mặc định `10` kết nối cho mỗi tiến trình `apps/api`).
   - Đặt `statement_timeout = DB_STATEMENT_TIMEOUT_MS` (mặc định `5000` ms) ngay ở tầng `pg.Pool` để PostgreSQL tự động huỷ mọi truy vấn treo quá 5 giây, bảo vệ pool trong cao điểm đêm hạn nộp.
3. **Phòng thủ chiều sâu ngay tại tầng PostgreSQL**: Không phó mặc hoàn toàn cho tầng ứng dụng — tính bất biến của bảng `audit_log` được cưỡng chế bằng trigger PL/pgSQL `FOR EACH STATEMENT`, và quyền đọc kho bài của dịch vụ `services/ai` bị khoá cứng trong role chỉ-đọc `ai_reader`.

---

## 2. Sơ đồ quan hệ thực thể (ERD)

```mermaid
erDiagram
    departments ||--o{ users : "department_id"
    departments ||--o{ courses : "department_id"
    courses ||--o{ enrollments : "course_id"
    courses ||--o{ assignments : "course_id"
    assignments ||--o{ groups : "assignment_id"
    assignments ||--o{ submissions : "assignment_id"
    groups ||--o{ group_members : "group_id"
    groups ||--o{ tasks : "group_id"
    groups ||--o{ evidence : "group_id"
    tasks ||--o{ evidence : "task_id"
    evidence ||--o{ evidence_acks : "evidence_id"
    submissions ||--o{ assessments : "submission_id"
    submissions ||--o{ archive_consents : "submission_id"
    assessments ||--o{ assessment_items : "assessment_id"
```

*(Các cột tham chiếu chéo theo ngữ cảnh như `courses.teacher_id`, `enrollments.user_id`, `groups.leader_id`, `group_members.user_id`, `tasks.assignee_id`, `evidence.author_id`, `submissions.student_id`, `submissions.group_id`, `archive_entries.submission_id` và `audit_log.actor_id` được giữ dạng khoá logic số nguyên có chỉ mục/ràng buộc duy nhất để linh hoạt khi nhập học liệu khoá cũ `legacy_key` và giữ nguyên vết kiểm toán bất biến).*

---

## 3. Các kiểu liệt kê (PostgreSQL Enums)

Migration `0001_init` định nghĩa 10 kiểu `ENUM` cấp cơ sở dữ liệu:

| Tên kiểu Enum | Các giá trị hợp lệ | Ý nghĩa nghiệp vụ |
| --- | --- | --- |
| `Role` | `STUDENT`, `TEACHER`, `SENIOR_TEACHER`, `ADMIN` | Vai trò người dùng: Sinh viên, Giảng viên, Trưởng khoa, Quản trị vận hành. |
| `AssignmentKind` | `INDIVIDUAL`, `GROUP` | Hình thức bài tập: cá nhân (từ bài 1) hoặc làm theo nhóm. |
| `GroupStatus` | `ACTIVE`, `SUBMITTED`, `GRADED`, `ARCHIVED` | Vòng đời nhóm: đang làm → đã nộp (khoá sửa) → đã chấm → đã đưa vào kho. |
| `TaskStatus` | `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE` | Trạng thái công việc trên bảng việc của nhóm. |
| `EvidenceKind` | `NOTE`, `LINK`, `FILE`, `MEETING` | Loại minh chứng đóng góp (ghi chú, liên kết, tệp minh hoạ, biên bản họp). |
| `AckVerdict` | `CONFIRM`, `DISPUTE` | Phán quyết xác nhận chéo của đồng đội: xác nhận hoặc phản đối. |
| `SubmissionStatus` | `SUBMITTED`, `GRADED`, `ARCHIVED` | Trạng thái bài nộp: đã nộp → đã chốt điểm → đang công bố trên kho bài. |
| `AssessmentStatus` | `DRAFT`, `FINAL` | Trạng thái bản chấm: bản nháp (AI hoặc tay) → bản điểm chính thức đã chốt. |
| `ItemDecision` | `PENDING`, `ACCEPTED`, `EDITED`, `MANUAL` | Quyết định của giảng viên trên từng mục tiêu chí: chờ duyệt, chấp nhận gợi ý AI, sửa điểm gợi ý, hoặc chấm tay hoàn toàn. |
| `PeerRound` | `MID`, `FINAL` | Đợt đánh giá đồng đội giữa kỳ / cuối kỳ (dành cho bảng `peer_ratings`). |

---

## 4. Đặc tả chi tiết các bảng dữ liệu

### 4.1. Tổ chức đào tạo: `departments`, `users`, `courses`, `enrollments`, `assignments`

| Bảng | Khóa chính (PK) | Cột chính & Kiểu dữ liệu | Khóa ngoại (FK) & Ràng buộc duy nhất (`UNIQUE`) |
| --- | --- | --- | --- |
| **`departments`** | `id` (`SERIAL`) | `code VARCHAR(20)`, `name VARCHAR(200)` | `UNIQUE (code)` |
| **`users`** | `id` (`SERIAL`) | `email VARCHAR(254)`, `display_name VARCHAR(120)`, `student_code VARCHAR(12)` *(nullable)*, `role "Role"`, `department_id INT` *(nullable với `ADMIN`)*, `created_at TIMESTAMP(3)` | `UNIQUE (email)`, `UNIQUE (student_code)`; FK `department_id → departments(id) ON DELETE SET NULL` |
| **`courses`** | `id` (`SERIAL`) | `code VARCHAR(20)`, `term VARCHAR(10)`, `title VARCHAR(200)`, `department_id INT`, `teacher_id INT` | `UNIQUE (code, term)`; FK `department_id → departments(id) ON DELETE RESTRICT` |
| **`enrollments`** | `(course_id, user_id)` | `course_id INT`, `user_id INT`, `created_at TIMESTAMP(3)` | FK `course_id → courses(id) ON DELETE RESTRICT` |
| **`assignments`** | `id` (`SERIAL`) | `course_id INT`, `code VARCHAR(20)`, `title VARCHAR(200)`, `kind "AssignmentKind"`, `due_at TIMESTAMP(3)`, `rubric JSONB DEFAULT '[]'`, `created_at TIMESTAMP(3)` | `UNIQUE (course_id, code)`; FK `course_id → courses(id) ON DELETE RESTRICT` |

- Cột `assignments.rubric` lưu mảng JSON các tiêu chí (`key`, `title`, `description`, `max_points`, `scope`: `'group' | 'individual'`), được xác thực chặt bằng `RubricCriterionSchema` (Zod) trước khi ghi và khi đọc ra chấm điểm.

### 4.2. Làm việc nhóm & Minh chứng: `groups`, `group_members`, `tasks`, `evidence`, `evidence_acks`

| Bảng | Khóa chính (PK) | Cột chính & Kiểu dữ liệu | Khóa ngoại (FK) & Ràng buộc duy nhất (`UNIQUE`) |
| --- | --- | --- | --- |
| **`groups`** | `id` (`SERIAL`) | `assignment_id INT`, `name VARCHAR(80)`, `topic VARCHAR(300)`, `leader_id INT` *(nullable)*, `status "GroupStatus" DEFAULT 'ACTIVE'`, `version INT DEFAULT 1` *(tăng lên 2 khi nhóm chuyển `ACTIVE → SUBMITTED` lúc nộp bài nhóm lần đầu; các lần chuyển `GRADED`/`ARCHIVED` sau đó không tăng; endpoint nhóm hiện không dùng `If-Match`/OCC trên cột này)* | `UNIQUE (assignment_id, name)`; FK `assignment_id → assignments(id) ON DELETE RESTRICT` |
| **`group_members`** | `(group_id, user_id)` | `group_id INT`, `user_id INT` | FK `group_id → groups(id) ON DELETE RESTRICT` |
| **`tasks`** | `id` (`SERIAL`) | `group_id INT`, `title VARCHAR(200)`, `description TEXT DEFAULT ''`, `assignee_id INT`, `status "TaskStatus" DEFAULT 'TODO'`, `size SMALLINT DEFAULT 1`, `size_set_by_id INT`, `due_at TIMESTAMP(3)`, `version INT DEFAULT 1`, `created_at`, `updated_at` | FK `group_id → groups(id) ON DELETE RESTRICT` |
| **`evidence`** | `id` (`SERIAL`) | `group_id INT`, `task_id INT` *(nullable)*, `author_id INT`, `kind "EvidenceKind"`, `body TEXT`, `text_chars INT`, `content_hash CHAR(64)`, `attendee_ids INT[] DEFAULT '{}'`, `created_at TIMESTAMP(3)` | `UNIQUE (group_id, content_hash)`; FK `group_id → groups(id) ON DELETE RESTRICT`; FK `task_id → tasks(id) ON DELETE SET NULL` |
| **`evidence_acks`** | `(evidence_id, user_id)` | `evidence_id INT`, `user_id INT`, `verdict "AckVerdict"`, `note VARCHAR(500)` *(nullable)*, `created_at TIMESTAMP(3)` | FK `evidence_id → evidence(id) ON DELETE RESTRICT` |

- **Ý nghĩa các cột đặc thù**:
  - `tasks.size` (`1 | 2 | 3`) và `tasks.size_set_by_id` giúp hàm thuần `contributionReport()` phát hiện cờ `self_sized` (khi thành viên có việc đã được xác minh với `size = 3` mà chính thành viên đó là người đặt `size_set_by_id`).
  - `tasks.version` phục vụ khoá lạc quan `updateMany({ where: { id, version: expected } })`.
  - `evidence.content_hash` (`CHAR(64)`) lưu mã băm SHA-256 của văn bản chuẩn hoá; kết hợp với `UNIQUE (group_id, content_hash)` chặn triệt để việc nộp trùng một minh chứng trong cùng nhóm ngay ở tầng PostgreSQL.
  - Khóa chính kép `(evidence_id, user_id)` trên `evidence_acks` cho phép mỗi đồng đội `upsert` phán quyết của mình mà không bao giờ sinh hai dòng xác nhận trùng cho một minh chứng.

### 4.3. Bài nộp & Chấm điểm: `submissions`, `assessments`, `assessment_items`

| Bảng | Khóa chính (PK) | Cột chính & Kiểu dữ liệu | Khóa ngoại (FK) & Ràng buộc duy nhất (`UNIQUE`) |
| --- | --- | --- | --- |
| **`submissions`** | `id` (`SERIAL`) | `assignment_id INT`, `student_id INT` *(nullable)*, `group_id INT` *(nullable)*, `text TEXT`, `text_chars INT`, `content_hash CHAR(64)`, `late BOOLEAN DEFAULT false`, `status "SubmissionStatus" DEFAULT 'SUBMITTED'`, `version INT DEFAULT 1`, `submitted_at TIMESTAMP(3)` | `UNIQUE (assignment_id, student_id)`, `UNIQUE (group_id)`; FK `assignment_id → assignments(id) ON DELETE RESTRICT` |
| **`assessments`** | `id` (`SERIAL`) | `submission_id INT`, `provider VARCHAR(20)` (`'stub'`, `'ollama'`, `'manual'`), `model VARCHAR(80)`, `status "AssessmentStatus" DEFAULT 'DRAFT'`, `created_by_id INT`, `created_at TIMESTAMP(3)`, `finalized_at TIMESTAMP(3)` *(nullable)* | FK `submission_id → submissions(id) ON DELETE RESTRICT` |
| **`assessment_items`** | `id` (`SERIAL`) | `assessment_id INT`, `criterion_key VARCHAR(40)`, `member_id INT` *(nullable cho tiêu chí chung của nhóm)*, `suggested_points DECIMAL(5,2)`, `rationale TEXT`, `citations INT[]`, `confidence DECIMAL(3,2)`, `needs_review BOOLEAN`, `reasons TEXT[]`, `decision "ItemDecision" DEFAULT 'PENDING'`, `final_points DECIMAL(5,2)`, `teacher_note VARCHAR(1000)`, `decided_by_id INT`, `decided_at TIMESTAMP(3)` | `UNIQUE (assessment_id, criterion_key, member_id)`; FK `assessment_id → assessments(id) ON DELETE RESTRICT` |

- Hai ràng buộc `UNIQUE (assignment_id, student_id)` và `UNIQUE (group_id)` trên `submissions` đảm bảo mỗi sinh viên (bài cá nhân) hoặc mỗi nhóm (bài nhóm) chỉ có tối đa một dòng bài nộp hiện hành; các lần nộp lại cập nhật trực tiếp trên dòng đó kèm tăng `version`.
- Cột mảng `assessment_items.citations` (`INTEGER[]`) phân biệt nguồn trích dẫn bằng dấu số học: **số nguyên dương** là `evidence.id` trong bảng minh chứng nhóm, còn **số nguyên âm** `-(i + 1)` đại diện cho đoạn văn thứ `i + 1` của văn bản bài nộp (`SUBMISSION`).
- Điểm số dùng kiểu số thập phân chính xác `DECIMAL(5,2)` và độ tin cậy dùng `DECIMAL(3,2)` thay vì số thực dấu phẩy động để tránh sai số làm tròn khi cộng tổng điểm.

### 4.4. Kho bài ẩn danh & Nhật ký kiểm toán: `archive_consents`, `archive_entries`, `audit_log`

| Bảng | Khóa chính (PK) | Cột chính & Kiểu dữ liệu | Khóa ngoại (FK) & Ràng buộc duy nhất (`UNIQUE`) |
| --- | --- | --- | --- |
| **`archive_consents`** | `(submission_id, user_id)` | `submission_id INT`, `user_id INT`, `consent BOOLEAN`, `updated_at TIMESTAMP(3)` | FK `submission_id → submissions(id) ON DELETE RESTRICT` |
| **`archive_entries`** | `id` (`SERIAL`) | `submission_id INT` *(nullable)*, `legacy_key VARCHAR(40)` *(nullable)*, `department_id INT`, `course_code VARCHAR(20)`, `term VARCHAR(10)`, `title VARCHAR(300)`, `text TEXT`, `grade_band VARCHAR(10)` (`'GIOI'`, `'KHA'`, `'TB'`), `published_by_id INT`, `published_at TIMESTAMP(3)`, `unpublished_at TIMESTAMP(3)` *(nullable)* | `UNIQUE (submission_id)`, `UNIQUE (legacy_key)` |
| **`audit_log`** | `id` (`BIGSERIAL`) | `actor_id INT` *(nullable)*, `action VARCHAR(50)`, `entity_type VARCHAR(30)`, `entity_id INT` *(nullable)*, `department_id INT` *(nullable)*, `meta JSONB DEFAULT '{}'`, `created_at TIMESTAMP(3)` | Trigger `audit_log_append_only` cấm `UPDATE`, `DELETE`, `TRUNCATE` |

- **`archive_entries` hoàn toàn không lưu danh tính**: Bảng này chỉ lưu văn bản `text` đã chạy qua `anonymize()`, mã học phần, học kỳ, tiêu đề, mã khoa `department_id` và dải xếp loại `grade_band` (không lưu điểm số cụ thể, không có cột tên hay mã sinh viên). Cột `legacy_key` (ví dụ `"import:101"`) cho phép `seed.ts` nạp idempotent các bài mẫu từ học kỳ trước chưa từng có dòng `submissions`. Cột `unpublished_at` hỗ trợ gỡ mềm tức thời (khi sinh viên rút đồng ý hoặc trưởng khoa/admin gỡ khẩn cấp) đồng thời kích hoạt `archive_signature()` bên `services/ai` tự dựng lại chỉ mục tìm kiếm.
- **`peer_ratings` (`PK (group_id, round, rater_id, ratee_id)`)**: được `ContributionService` (`GET /groups/:id/contribution`) và `AssessmentsService` (dựng báo cáo cho nháp chấm) đọc để hàm `contributionReport()` tính `peerFactor` và cờ `peer_outlier`. Hiện **chưa có endpoint ghi** vào bảng này, nên ở MVP bảng luôn rỗng và `peerFactor = null`/cờ `peer_outlier` chưa phát sinh; phần ghi đánh giá đồng đội dành cho Đợt 2.
- **`idempotency_keys` (`PK (key)`)**: chưa được dùng ở MVP, dự phòng cho cơ chế khoá idempotency theo header ở các tác vụ bất đồng bộ Đợt 2.

---

## 5. Thiết kế chỉ mục (Indexes) cho phân trang con trỏ và lọc theo khoa

Hệ thống cấm phân trang `OFFSET` trên các danh sách tăng trưởng theo thời gian và kiểm chứng kế hoạch thực thi thực tế bằng `EXPLAIN (FORMAT JSON)` trong `apps/api/test/e2e/sql-plan.e2e-spec.ts` (với `enable_seqscan = off` để chứng minh PostgreSQL sử dụng đúng `Index Scan` / `Index Only Scan` / `Bitmap Index Scan`):

| Tên chỉ mục | Bảng & Cột đánh chỉ mục | Truy vấn phục vụ trực tiếp |
| --- | --- | --- |
| `submissions_assignment_id_submitted_at_id_idx` | `submissions (assignment_id, submitted_at, id)` | Phân trang con trỏ kép `(submittedAt, id)` cho `GET /assignments/:id/submissions` của giảng viên — thời gian phản hồi ổn định $O(\log N)$ kể cả ở trang sâu. |
| `submissions_content_hash_idx` | `submissions (content_hash)` | Tra cứu nhanh dấu vân tay nội dung bài nộp để kiểm tra trùng lặp / đối chiếu. |
| `audit_log_department_id_id_idx` | `audit_log (department_id, id)` | Lọc nhật ký kiểm toán theo khoa của Trưởng khoa kết hợp phân trang con trỏ ngược `WHERE department_id = $1 AND id < $2 ORDER BY id DESC LIMIT $3` (`GET /audit`). |
| `audit_log_actor_id_id_idx` | `audit_log (actor_id, id)` | Truy vết lịch sử thao tác theo người thực hiện sắp giảm dần theo `id`. |
| `audit_log_entity_type_entity_id_idx` | `audit_log (entity_type, entity_id)` | Truy vết vòng đời kiểm toán của một thực thể cụ thể (bài nộp, bản chấm, nhóm, minh chứng). |
| `archive_entries_department_id_idx` | `archive_entries (department_id)` | Lọc danh sách bài trong kho theo đúng khoa của giảng viên tại `GET /archive` (`WHERE department_id = $1 AND unpublished_at IS NULL`). |
| `tasks_group_id_status_id_idx` | `tasks (group_id, status, id)` | Đọc bảng việc của nhóm theo đúng thứ tự `ORDER BY status ASC, id ASC` (`GET /groups/:id/tasks`). |
| `evidence_group_id_created_at_id_idx` | `evidence (group_id, created_at, id)` | Đọc dòng thời gian minh chứng của nhóm mới nhất trước `ORDER BY created_at DESC, id DESC` (`GET /groups/:id/evidence`). |
| `assessments_submission_id_id_idx` | `assessments (submission_id, id)` | Lấy bản chấm mới nhất của bài nộp `ORDER BY id DESC LIMIT 1`. |
| `courses_teacher_id_idx` | `courses (teacher_id)` | Liệt kê danh sách lớp giảng viên đang phụ trách (`GET /me/courses`). |
| `enrollments_user_id_idx` | `enrollments (user_id)` | Tìm nhanh các học phần sinh viên đã đăng ký khi truy vấn `GET /me/assignments` (tránh quét tuần tự bảng `enrollments` có khoá chính bắt đầu bằng `course_id`). |
| `group_members_user_id_idx` | `group_members (user_id)` | Tìm nhanh nhóm của một sinh viên trong bài tập nhóm (bổ trợ cho PK `(group_id, user_id)`). |

---

## 6. Bảo vệ tính bất biến của `audit_log` (Append-Only Trigger)

Bảng `audit_log` được bảo vệ trực tiếp ở tầng PostgreSQL bằng migration viết tay `apps/api/prisma/migrations/0002_audit_guard/migration.sql`:

```sql
CREATE OR REPLACE FUNCTION audit_log_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only' USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER audit_log_append_only
  BEFORE UPDATE OR DELETE OR TRUNCATE ON "audit_log"
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_append_only();
```

**Đặc điểm kỹ thuật quan trọng**:
- Trigger gắn ở mức **`FOR EACH STATEMENT`** thay vì `FOR EACH ROW` và bao phủ cả **`TRUNCATE`** lẫn `UPDATE` và `DELETE`. Nhờ đó, ngay cả khi câu lệnh `DELETE FROM audit_log WHERE id = -1` không khớp dòng nào hoặc bảng đang rỗng, PostgreSQL vẫn lập tức ném lỗi SQLSTATE `42501` (`insufficient_privilege`) với thông điệp `audit_log is append-only`.
- Quy tắc này áp dụng lên cả tài khoản chủ sở hữu kết nối từ `apps/api`, đảm bảo không một lỗi lập trình nào trong tầng ứng dụng có thể sửa hoặc xoá lịch sử kiểm toán.

---

## 7. Cô lập quyền cấp DB cho role chỉ-đọc `ai_reader`

Để ngăn chặn tuyệt đối nguy cơ dịch vụ Python `services/ai` truy cập danh tính sinh viên (`users`), bài nộp gốc chưa ẩn danh (`submissions`), minh chứng nhóm (`evidence`) hay tự ý sửa dữ liệu, quyền cơ sở dữ liệu của `services/ai` được tách thành một role riêng biệt qua 2 bước:

1. **Tạo role chỉ-đọc khi khởi tạo Postgres (`infra/postgres/10-ai-reader.sh`)**:
   ```sql
   CREATE ROLE ai_reader LOGIN PASSWORD '<AI_READER_PASSWORD>';
   ALTER ROLE ai_reader SET default_transaction_read_only = on;
   ```
   Thiết lập `default_transaction_read_only = on` khoá mọi giao dịch của `ai_reader` ở chế độ chỉ-đọc ngay từ cấu hình phiên của PostgreSQL.

2. **Chỉ cấp quyền `SELECT` trên duy nhất bảng `archive_entries` (`0002_audit_guard/migration.sql`)**:
   ```sql
   DO $$
   BEGIN
     IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ai_reader') THEN
       EXECUTE 'GRANT USAGE ON SCHEMA public TO ai_reader';
       EXECUTE 'GRANT SELECT ON "archive_entries" TO ai_reader';
     END IF;
   END
   $$;
   ```
   - `ai_reader` **chỉ đọc được** bảng `archive_entries` (nơi chỉ chứa các bài đã chấm xong, đủ 100% tác giả đồng ý và đã qua bước xoá định danh `anonymize()`).
   - Mọi câu lệnh `SELECT` từ `ai_reader` vào `users`, `submissions`, `evidence`, `assessments`, `groups`, `audit_log`... đều bị PostgreSQL chặn cứng với lỗi `permission denied for table ...`.
