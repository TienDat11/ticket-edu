# Tham chiếu HTTP API (`apps/api` & `services/ai`)

Tài liệu này mô tả đầy đủ hợp đồng giao tiếp HTTP của **TicketFlow Edu**, bao gồm cổng nghiệp vụ `apps/api` (NestJS 12, cổng `3000`, ánh xạ host `http://localhost:3115`) và dịch vụ nội bộ `services/ai` (FastAPI, cổng `8000`, ánh xạ host `http://localhost:8115`).

Mọi đường dẫn, tham số, mã trạng thái HTTP và mã lỗi dưới đây khớp 100% với mã nguồn thực tế trong `apps/api/src/**`, `services/ai/ai/**` và `apps/web/src/lib/**`.

---

## 1. Quy ước chung

### 1.1. Xác thực: Bearer Token HMAC và Cookie phiên từ `apps/web`

- **Định dạng token (`apps/api/src/auth/token.ts`)**:
  ```text
  v1.<userId>.<expEpochSec>.<sigBase64Url>
  ```
  Trong đó `sigBase64Url = base64url(HMAC-SHA256(AUTH_SECRET, "v1.<userId>.<expEpochSec>"))`, thời gian sống `TOKEN_TTL_S = 28800` giây (8 giờ). Chữ ký được kiểm tra bằng `crypto.timingSafeEqual`.
- **Gọi trực tiếp `apps/api`**: Mọi endpoint không gắn `@Public()` đều được bảo vệ bởi `AuthGuard` toàn cục và yêu cầu header:
  ```http
  Authorization: Bearer v1.<userId>.<expEpochSec>.<sigBase64Url>
  ```
  Thiếu header, sai tiền tố `Bearer `, chữ ký không khớp, token hết hạn hoặc `userId` không tồn tại trong bảng `users` đều trả `401 unauthenticated`.
- **Cơ chế phiên qua `apps/web`**:
  - Khi người dùng đăng nhập qua Server Action `loginAction` (`apps/web/src/app/dang-nhap/actions.ts`), trình chủ Next.js đổi email lấy token rồi ghi cookie phiên `tfe_token` với các cờ `httpOnly: true`, `sameSite: 'lax'`, `secure: process.env.NODE_ENV === 'production'`, `maxAge: 28800`, `path: '/'`.
  - Khi kết xuất SSR hoặc xử lý Server Action, hàm `authedFetch()` (`apps/web/src/lib/session.ts`) đọc cookie `tfe_token`, đính kèm vào header `Authorization: Bearer <token>` để gọi sang `apps/api`. Nếu thiếu cookie hoặc `apps/api` trả `401`, `authedFetch()` tự động chuyển hướng người dùng về `/dang-nhap`.
- **Gọi nội bộ `services/ai`**: Chỉ `apps/api` gọi sang `services/ai` kèm header `x-internal-token: <AI_INTERNAL_TOKEN>` (đối chiếu thời gian hằng bằng `hmac.compare_digest` trong `services/ai/ai/security.py`).

### 1.2. Phân trang con trỏ (Keyset Pagination — không dùng `OFFSET`)

Các endpoint danh sách lớn dùng chung schema `ListQuerySchema` (`apps/api/src/common/keyset.ts`):

- **Query parameters**:
  - `limit`: số nguyên từ `1` đến `50`, mặc định `20` (`LIST_LIMIT_DEFAULT = 20`, `LIST_LIMIT_MAX = 50`).
  - `cursor` *(tuỳ chọn)*: chuỗi tối đa `200` ký tự lấy nguyên văn từ trường `nextCursor` của trang liền trước. Sai định dạng trả `400 validation_error` với `details.fields.cursor`.
- **Hai dạng con trỏ trong hệ thống**:
  1. **Con trỏ kép `(at, id)` mã hoá `base64url`** (`encodeCursor` / `decodeCursor`): mã hoá mảng JSON `[at.toISOString(), id]`, dùng cho `GET /me/assignments` (sắp theo `dueAt ASC, id ASC`) và `GET /assignments/:id/submissions` (sắp theo `submittedAt ASC, id ASC`).
  2. **Con trỏ ID số nguyên lớn (`BigInt`)** (`decodeIdCursor` / `pageById`): chuỗi số thập phân khớp `/^[1-9]\d{0,18}$/`, dùng cho bảng chỉ-thêm `GET /audit` (sắp theo `id DESC`, trang tiếp theo lọc `id < beforeId`).
- **Cấu trúc phản hồi phân trang (`Page<T>`)**:
  ```json
  {
    "items": [],
    "nextCursor": "WyIyMDI2LTEyLTI0VDAwOjAwOjAwLjAwMFoiLDEyXQ"
  }
  ```
  Truy vấn DB luôn đọc `take = limit + 1` dòng; nếu số dòng trả về `<= limit` thì `nextCursor` bằng `null`.

### 1.3. Kiểm soát đồng thời bằng header `If-Match`

Các thao tác cập nhật tài nguyên có cột `version` (`PATCH /tasks/:id` và nộp lại bài `POST /assignments/:id/submissions`) sử dụng kiểm soát đồng thời lạc quan qua header `If-Match` (`apps/api/src/tasks/if-match.ts`):

- Chấp nhận số phiên bản nguyên dương hoặc dạng ETag có dấu nháy / tiền tố yếu (ví dụ: `If-Match: 2`, `If-Match: "2"`, `If-Match: W/"2"`).
- Thiếu `If-Match` khi cập nhật việc hoặc nộp lại bài đã tồn tại → `428 precondition_required`.
- Giá trị không phải số nguyên dương → `400 validation_error` (`details.fields["If-Match"]`).
- Phiên bản gửi lên khác `version` hiện hành trong DB → `409 version_conflict` kèm `details: { "currentVersion": <number | null> }`.

### 1.4. Cấu trúc lỗi chuẩn và bảng mã HTTP

Mọi phản hồi lỗi từ cả `apps/api` (`ErrorsFilter`) lẫn `services/ai` (`install_error_handlers`) đều trả về đối tượng JSON lỗi thống nhất gồm 3 trường (`error.code`, `error.message`, `error.details`), tuyệt đối không lộ stack trace hay tên bảng:

```json
{
  "code": "validation_error",
  "message": "Dữ liệu gửi lên chưa hợp lệ.",
  "details": {
    "fields": {
      "text": "Too small: expected string to have >=200 characters"
    }
  }
}
```

Trong đó `details` chỉ xuất hiện khi có dữ liệu bổ sung (như `fields` cho lỗi từng ô biểu mẫu, `{ currentVersion }` khi xung đột phiên bản, `{ existingId, authorId }` khi trùng minh chứng, `{ pending }` khi chốt điểm còn mục treo, hoặc `{ service: "ai" }` khi dịch vụ AI gián đoạn).

#### Bảng tổng hợp mã HTTP và mã lỗi (`apps/api/src/common/error-codes.ts`)

| HTTP | Mã lỗi (`error.code`) | Thông điệp tiếng Việt (`error.message`) | Tình huống phát sinh |
| --- | --- | --- | --- |
| `400` | `validation_error` | Dữ liệu gửi lên chưa hợp lệ. | Body/query/header sai schema Zod (`details.fields`), `cursor` hỏng, URL minh chứng `LINK` sai giao thức, bài tập chưa có rubric. |
| `401` | `unauthenticated` | Bạn cần đăng nhập. | Thiếu/sai Bearer token, token hết hạn, email `dev-login` không tồn tại, hoặc sai `x-internal-token` ở `services/ai`. |
| `403` | `forbidden` | Bạn không có quyền làm việc này. | Từ chối quyền chung từ `HttpException(403)`. |
| `403` | `forbidden_role` | Vai trò của bạn không được làm việc này. | Vai trò không nằm trong danh sách cho phép của hành động trong `can()`. |
| `403` | `not_in_department` | Bạn không thuộc khoa này. | Trưởng khoa thao tác/tra cứu dữ liệu thuộc khoa khác. |
| `403` | `not_course_teacher` | Bạn không dạy lớp học phần này. | Giảng viên thao tác trên lớp học phần do người khác phụ trách. |
| `403` | `not_group_member` | Bạn không ở trong nhóm này. | Sinh viên xem/thao tác trên nhóm mình không tham gia. |
| `403` | `not_group_leader` | Chỉ nhóm trưởng mới làm được việc này. | Thành viên thường tạo việc hoặc nộp bài cho nhóm. |
| `403` | `not_task_owner` | Việc này không giao cho bạn. | Thành viên thường sửa việc đang giao cho người khác. |
| `403` | `own_evidence` | Bạn không tự xác nhận minh chứng của chính mình. | Tác giả tự gọi `POST /evidence/:id/ack` trên minh chứng của mình. |
| `403` | `group_locked` | Nhóm đã khoá, không sửa được nữa. | Sửa việc, ghi/xác nhận minh chứng hoặc nộp qua nhóm đã `SUBMITTED`/`GRADED`/`ARCHIVED`. |
| `403` | `not_enrolled` | Bạn chưa có tên trong lớp học phần này. | Sinh viên xem đề hoặc nộp bài cá nhân ở lớp chưa đăng ký. |
| `403` | `not_submission_owner` | Bài nộp này không phải của bạn hay nhóm bạn. | Sinh viên xem bài/điểm hoặc đổi đồng ý kho trên bài của người khác. |
| `403` | `not_graded` | Bài chưa chấm xong nên chưa đưa vào kho được. | Xem trước/công bố kho khi bài nộp chưa ở trạng thái `GRADED`/`ARCHIVED`. |
| `403` | `consent_missing` | Chưa đủ thành viên đồng ý đưa bài vào kho. | Xem trước/công bố kho khi còn ít nhất một tác giả chưa đồng ý. |
| `404` | `not_found` | Không tìm thấy dữ liệu. | ID không hợp lệ/không tồn tại, Prisma `P2025`, chưa có bài nộp/bản chấm, hoặc `DEV_LOGIN=0`. |
| `409` | `conflict` | Dữ liệu bị trùng. | Xung đột dữ liệu chung. |
| `409` | `version_conflict` | Dữ liệu vừa được người khác sửa. Hãy tải lại rồi thử lại. | `If-Match` lệch `version` hiện tại khi cập nhật việc hoặc nộp lại bài (`details.currentVersion`). |
| `409` | `duplicate_evidence` | Minh chứng này đã được ghi trước đó. | Trùng `(groupId, contentHash)` khi tạo minh chứng (`details: { existingId, authorId }`). |
| `409` | `preview_stale` | Bản xem trước đã cũ vì dữ liệu vừa đổi. Hãy xem lại rồi chốt. | `previewSha256` khi công bố kho không khớp văn bản ẩn danh hiện hành. |
| `422` | `already_graded` | Bài này đã chốt điểm. | Nộp lại bài, chạy nháp chấm mới hoặc sửa mục chấm trên bài/bản chấm đã chốt. |
| `422` | `items_pending` | Còn mục chấm chưa duyệt, chưa chốt điểm được. | Gọi `finalize` khi còn mục `decision === 'PENDING'` (`details: { pending }`). |
| `422` | `grade_not_ready` | Bài chưa có điểm chính thức. | Xem `GET /submissions/:id/grade` khi bài nộp còn ở trạng thái `SUBMITTED`. |
| `422` | `not_group_assignment` | Bài tập này không làm theo nhóm. | Tạo nhóm trên bài tập có `kind === 'INDIVIDUAL'`. |
| `422` | `nothing_to_accept` | Không có gì để chấp nhận. | Chọn `decision: 'ACCEPTED'` trên mục chấm có `suggestedPoints === null`. |
| `422` | `invalid_transition` | Không chuyển việc sang trạng thái này được. | Chuyển trạng thái task ngoài đồ thị `TASK_TRANSITIONS` hoặc trùng trạng thái cũ. |
| `422` | `assignee_required` | Cần có người nhận việc trước khi bắt đầu. | Chuyển task sang `IN_PROGRESS` khi `assigneeId === null`. |
| `422` | `member_not_enrolled` | Có thành viên chưa có tên trong lớp học phần. | Tạo nhóm chứa sinh viên chưa có bản ghi trong `enrollments` của lớp. |
| `422` | `assignee_not_member` | Người nhận việc phải là thành viên nhóm. | Giao task cho `userId` không nằm trong `group_members` của nhóm. |
| `422` | `task_not_in_group` | Việc này không thuộc nhóm đã chọn. | Gắn minh chứng vào `taskId` không thuộc `groupId` hiện tại. |
| `428` | `precondition_required` | Thiếu phiên bản dữ liệu (header If-Match). | Gọi `PATCH /tasks/:id` hoặc nộp lại bài mà không gửi header `If-Match`. |
| `429` | `rate_limited` | Bạn thao tác quá nhanh, thử lại sau ít giây. | Mã dự phòng trong bảng lỗi; MVP chưa có bộ giới hạn tần suất nên hiện chưa phát sinh (Đợt 2). |
| `500` | `internal_error` | Có lỗi phía máy chủ. Thử lại sau. | Lỗi không mong đợi hoặc dữ liệu JSON rubric trong DB bị hỏng. |
| `503` | `service_unavailable` | Máy chủ tạm thời không phục vụ được. Thử lại sau. | Mất kết nối PostgreSQL, `services/ai` không phản hồi/timeout/trả schema lạ, hoặc Ollama lỗi (`details: { service }`). |

---

## 2. Danh mục HTTP Endpoints của `apps/api`

### 2.1. Nhóm Health & Xác thực (`Auth` / `Me`)

#### `GET /health`
- **Xác thực**: Công khai (`@Public()`).
- **Chức năng**: Kiểm tra kết nối PostgreSQL (`SELECT 1`).
- **Phản hồi**: `200 OK` `{ "status": "ok" }` hoặc `503` `service_unavailable`.

#### `POST /auth/dev-login`
- **Xác thực**: Công khai (`@Public()`). Chỉ hoạt động khi biến môi trường `DEV_LOGIN=1` (nếu `DEV_LOGIN=0` trả `404 not_found`).
- **Body**: `{ "email": "sv.an@uni.test" }`
- **Phản hồi**: `200 OK`
  ```json
  {
    "token": "v1.5.1797580800.abc123...",
    "user": {
      "id": 5,
      "email": "sv.an@uni.test",
      "displayName": "Lê Văn An",
      "role": "STUDENT",
      "departmentId": 1
    }
  }
  ```
- **Lỗi**: `400 validation_error`, `401 unauthenticated` (email không tồn tại), `404 not_found` (`DEV_LOGIN=0`).

#### `GET /me`
- **Xác thực**: Bearer token (mọi vai trò).
- **Phản hồi**: `200 OK` — đối tượng `LoginUser` (`{ id, email, displayName, role, departmentId }`).

#### `GET /me/courses`
- **Quyền**: `TEACHER` (trả về các lớp mình dạy) hoặc `SENIOR_TEACHER` (trả về mọi lớp thuộc khoa mình). Vai trò khác nhận `403 forbidden_role`.
- **Phản hồi**: `200 OK`
  ```json
  [
    {
      "code": "INT3110",
      "term": "2026-1",
      "title": "Phân tích và thiết kế hệ thống thông tin",
      "assignments": [
        {
          "id": 1,
          "code": "BT1",
          "title": "Bài tập 1: phân tích yêu cầu",
          "kind": "INDIVIDUAL",
          "dueAt": "2026-12-24T00:00:00.000Z",
          "toGrade": 3
        }
      ]
    }
  ]
  ```

#### `GET /me/assignments`
- **Quyền**: Người dùng đã đăng nhập (dành cho sinh viên xem bài tập các lớp đã đăng ký, sắp theo `dueAt ASC, id ASC`).
- **Query**: `?limit=20&cursor=<base64url>`
- **Phản hồi**: `200 OK` (`Page<MyAssignmentItem>`)
  ```json
  {
    "items": [
      {
        "id": 2,
        "code": "BTL",
        "title": "Bài tập lớn: thiết kế hệ thống",
        "kind": "GROUP",
        "dueAt": "2027-01-16T00:00:00.000Z",
        "course": { "code": "INT3110", "term": "2026-1", "title": "Phân tích và thiết kế hệ thống thông tin" },
        "myGroupId": 1,
        "mySubmission": { "id": 10, "version": 1, "late": false, "status": "SUBMITTED" }
      }
    ],
    "nextCursor": null
  }
  ```

---

### 2.2. Nhóm Học phần, Bài tập & Bài nộp (`Courses` / `Assignments` / `Submissions`)

#### `POST /courses/:code/:term/assignments`
- **Quyền**: `can(actor, 'course.manage', ...)` — `TEACHER` dạy lớp hoặc `SENIOR_TEACHER` cùng khoa.
- **Body**:
  ```json
  {
    "code": "BT2",
    "title": "Bài tập 2: Đặc tả ca sử dụng",
    "kind": "INDIVIDUAL",
    "dueAt": "2026-12-30T16:59:59.000Z",
    "rubric": [
      {
        "key": "noi_dung",
        "title": "Nội dung phân tích",
        "description": "Đủ tác nhân và luồng sự kiện",
        "max_points": 10,
        "scope": "individual"
      }
    ]
  }
  ```
- **Phản hồi**: `201 Created` `{ "id": 5, "code": "BT2" }`. Ghi audit `assignment.created`.

#### `POST /courses/:code/:term/assignments/:acode/groups`
- **Quyền**: `can(actor, 'course.manage', ...)`. Bài tập `:acode` phải có `kind === 'GROUP'` (nếu không trả `422 not_group_assignment`). Mọi email phải tồn tại trong `users` (`404 not_found`) và đã đăng ký lớp học phần (`422 member_not_enrolled`).
- **Body**:
  ```json
  {
    "name": "Nhóm 1",
    "topic": "Hệ thống quản lý mượn trả thư viện",
    "leaderEmail": "sv.an@uni.test",
    "memberEmails": ["sv.an@uni.test", "sv.binh@uni.test", "sv.chi@uni.test"]
  }
  ```
- **Phản hồi**: `201 Created` `{ "id": 1, "version": 1 }`. Ghi audit `group.created`.

#### `GET /assignments/:id`
- **Quyền**: `canViewAssignment()` — `STUDENT` có trong lớp (`403 not_enrolled`), `TEACHER` dạy lớp (`403 not_course_teacher`), hoặc `SENIOR_TEACHER` cùng khoa (`403 not_in_department`).
- **Phản hồi**: `200 OK`
  ```json
  {
    "id": 2,
    "code": "BTL",
    "title": "Bài tập lớn: thiết kế hệ thống",
    "kind": "GROUP",
    "dueAt": "2027-01-16T00:00:00.000Z",
    "rubric": [],
    "course": { "code": "INT3110", "term": "2026-1", "title": "Phân tích và thiết kế hệ thống thông tin" },
    "myGroupId": 1,
    "iAmLeader": true
  }
  ```

#### `GET /assignments/:id/submissions/me`
- **Quyền**: `can(actor, 'submission.view', ...)`.
- **Phản hồi**: `200 OK` (`SubmissionOut`: `{ id, version, late, status, text, submittedAt }`) hoặc `404 not_found` nếu chưa nộp.

#### `POST /assignments/:id/submissions`
- **Quyền**: `can(actor, 'submission.create', ...)` — chỉ `STUDENT` đã đăng ký lớp (với `INDIVIDUAL`) hoặc nhóm trưởng của nhóm đang `ACTIVE` (với `GROUP`).
- **Headers**:
  - Lần nộp đầu: không gửi `If-Match` (nếu gửi sẽ nhận `409 version_conflict` với `currentVersion: null`).
  - Nộp lại: bắt buộc `If-Match: <version>` (`428 precondition_required` nếu thiếu).
- **Body**: `{ "text": "<văn bản từ 200 đến 100.000 ký tự>" }`
- **Phản hồi**:
  - `201 Created` khi tạo bài nộp mới (với bài nhóm, nhóm tự động chuyển sang `SUBMITTED` và bị khoá; ghi audit `submission.created`).
  - `200 OK` khi nộp lại: nếu `contentHash` không đổi thì trả nguyên bản hiện có mà không tăng `version`; nếu nội dung đổi và khớp `If-Match` thì tăng `version` lên 1 và ghi audit `submission.updated`.
- **Lỗi**: `400`, `403` (`not_enrolled`, `not_group_member`, `not_group_leader`, `group_locked`), `409 version_conflict`, `422 already_graded`, `428 precondition_required`.

#### `GET /assignments/:id/submissions`
- **Quyền**: `TEACHER` dạy lớp hoặc `SENIOR_TEACHER` cùng khoa.
- **Query**: `?limit=20&cursor=<base64url>` (sắp theo `submittedAt ASC, id ASC`).
- **Phản hồi**: `200 OK` (`Page<SubmissionOut & { studentId, groupId, authorName }>`).

---

### 2.3. Nhóm Làm việc nhóm, Minh chứng & Đóng góp (`Groups` / `Tasks` / `Evidence` / `Contribution`)

#### `GET /groups/:id`
- **Quyền**: Thành viên nhóm, `TEACHER` dạy lớp, hoặc `SENIOR_TEACHER` cùng khoa (`contribution.view`).
- **Phản hồi**: `200 OK` `{ id, assignmentId, name, topic, status, version, leaderId, members: [{ userId, displayName, email }] }`.

#### `GET /groups/:id/tasks`
- **Quyền**: `contribution.view`.
- **Phản hồi**: `200 OK` — mảng `TaskOut[]` (tối đa `200` việc, sắp theo `status ASC, id ASC`):
  `[{ id, groupId, title, description, assigneeId, status, size, sizeSetById, dueAt, version, createdAt, updatedAt }]`.

#### `POST /groups/:id/tasks`
- **Quyền**: `can(actor, 'task.create', ...)` — nhóm trưởng hoặc giảng viên dạy lớp, khi nhóm đang `ACTIVE` (`403 group_locked` nếu đã nộp).
- **Body**: `{ "title": "Vẽ sơ đồ ERD", "description": "...", "assigneeId": 6, "size": 2, "dueAt": "2027-01-10T00:00:00.000Z" }` (`size` nhận `1 | 2 | 3`, mặc định `1`).
- **Phản hồi**: `201 Created` (`TaskOut`). Ghi audit `task.created`. Lỗi `422 assignee_not_member` nếu `assigneeId` không thuộc nhóm.

#### `PATCH /tasks/:id`
- **Quyền**: `can(actor, 'task.update', ...)` — người được giao việc, nhóm trưởng hoặc giảng viên dạy lớp; nhóm đang `ACTIVE`.
- **Headers**: Bắt buộc `If-Match: <version>`.
- **Body**: Ít nhất một trong các trường `{ "status": "IN_PROGRESS", "assigneeId": 6, "size": 3 }`.
  - Đồ thị chuyển trạng thái hợp lệ: `TODO → [IN_PROGRESS]`, `IN_PROGRESS → [IN_REVIEW, TODO]`, `IN_REVIEW → [DONE, IN_PROGRESS]`, `DONE → [IN_REVIEW]`.
- **Phản hồi**: `200 OK` (`TaskOut` với `version` tăng 1). Ghi audit `task.updated`.
- **Lỗi**: `400`, `403`, `409 version_conflict`, `422` (`invalid_transition`, `assignee_required`, `assignee_not_member`), `428 precondition_required`.

#### `GET /groups/:id/evidence`
- **Quyền**: `contribution.view`.
- **Phản hồi**: `200 OK` — mảng `EvidenceOut[]` (tối đa `200` dòng, mới nhất trước, kèm mảng `acks: [{ userId, verdict, note }]`).

#### `POST /groups/:id/evidence`
- **Quyền**: `can(actor, 'evidence.create', ...)` — `STUDENT` là thành viên nhóm, nhóm đang `ACTIVE`.
- **Body**:
  ```json
  {
    "kind": "NOTE",
    "body": "Đã hoàn thành đặc tả 5 ca sử dụng chính và kiểm tra chéo với đề bài.",
    "taskId": 12,
    "attendeeIds": [5, 6]
  }
  ```
  (`body`: `1..20000` ký tự; `attendeeIds` chỉ hợp lệ khi `kind === "MEETING"` và mọi ID phải là thành viên nhóm).
- **Phản hồi**: `201 Created` (`EvidenceOut`). Ghi audit `evidence.created`.
- **Chống trùng**: Nếu trùng `(groupId, contentHash)`, API ghi audit `evidence.duplicate_attempt` trong giao dịch riêng rồi trả `409 duplicate_evidence` kèm `details: { "existingId": 3, "authorId": 5 }`.

#### `POST /evidence/:id/ack`
- **Quyền**: `can(actor, 'evidence.ack', ...)` — `STUDENT` cùng nhóm **khác** tác giả minh chứng (`403 own_evidence` nếu tự xác nhận), nhóm đang `ACTIVE`.
- **Body**: `{ "verdict": "CONFIRM", "note": "Đã kiểm tra tài liệu trên nhánh chung." }` (`verdict`: `CONFIRM | DISPUTE`, `note` tối đa `500` ký tự).
- **Phản hồi**: `201 Created` (`EvidenceOut` cập nhật). Ghi audit `evidence.acked`.

#### `GET /groups/:id/contribution`
- **Quyền**: `contribution.view`.
- **Phản hồi**: `200 OK` — phân nhánh theo vai trò người gọi:
  - Với `TEACHER` / `SENIOR_TEACHER`: `{ "scope": "all", "members": [MemberReport, ...], "groupFlags": ["dominant_member"] }`.
  - Với `STUDENT` trong nhóm (chỉ thấy phần đóng góp của chính mình): `{ "scope": "me", "me": MemberReport, "groupFlags": [] }`.

---

### 2.4. Nhóm Chấm nháp AI, Hàng chờ duyệt & Điểm số (`Assessments` / `Review Queue` / `Grades`)

#### `POST /submissions/:id/assessments`
- **Quyền**: `can(actor, 'assessment.run', ...)` — chỉ `TEACHER` hoặc `SENIOR_TEACHER` trực tiếp dạy lớp.
- **Query**: `?manual=1` (hoặc `?manual=true`) để tạo phiếu chấm thủ công không gọi `services/ai`.
- **Phản hồi**: `201 Created`
  ```json
  {
    "id": 4,
    "status": "DRAFT",
    "provider": "stub",
    "model": "stub-overlap-v1",
    "itemCount": 5,
    "needsReviewCount": 2
  }
  ```
  Ghi audit `assessment.drafted`.
- **Lỗi**: `400 validation_error` (rubric rỗng), `403`, `404`, `422 already_graded`, `503 service_unavailable` (khi không bật `manual=1` mà `services/ai` lỗi/timeout).

#### `GET /submissions/:id/assessment`
- **Quyền**: `assessment.view` (`TEACHER` dạy lớp hoặc `SENIOR_TEACHER` cùng khoa).
- **Phản hồi**: `200 OK` `{ "id": 4, "status": "DRAFT", "provider": "stub" }` (bản chấm mới nhất) hoặc `404 not_found`.

#### `GET /assessments/:id`
- **Quyền**: `assessment.view`.
- **Phản hồi**: `200 OK` (`AssessmentView`) — đầy đủ thông tin bản chấm và danh sách `items` (mỗi mục kèm `title`, `maxPoints`, `member: { userId, name, ref }`, `suggestedPoints`, `rationale`, `confidence`, `needsReview`, `reasons`, `decision`, `finalPoints`, `teacherNote`, `citations: [{ id, label }]`).

#### `GET /review-queue`
- **Quyền**: `TEACHER` hoặc `SENIOR_TEACHER`.
- **Phản hồi**: `200 OK` — tối đa `100` mục `decision === 'PENDING'` của các lớp người gọi trực tiếp dạy, sắp xếp `needsReview DESC, confidence ASC, id ASC`.

#### `PATCH /assessment-items/:id`
- **Quyền**: `can(actor, 'grade.finalize', ...)` — giảng viên trực tiếp dạy lớp; bản chấm đang ở trạng thái `DRAFT` (`422 already_graded` nếu đã `FINAL`).
- **Body**: `{ "decision": "EDITED", "finalPoints": 3.5, "teacherNote": "Có minh chứng họp nhưng thiếu kiểm thử." }`
  - `decision: "ACCEPTED"` giữ nguyên `suggestedPoints` (nếu `null` trả `422 nothing_to_accept`).
  - `decision: "EDITED" | "MANUAL"` bắt buộc gửi `finalPoints` nằm trong `[0, max_points]`.
- **Phản hồi**: `200 OK` `{ "id": 15, "decision": "EDITED", "finalPoints": 3.5 }`. Ghi audit `assessment.item_decided`.

#### `POST /assessments/:id/finalize`
- **Quyền**: `can(actor, 'grade.finalize', ...)`.
- **Điều kiện**: Không còn mục nào `decision === 'PENDING'` (nếu còn trả `422 items_pending` kèm `details: { "pending": <số mục> }`).
- **Phản hồi**: `200 OK` `{ "id": 4, "status": "FINAL", "finalizedAt": "2026-12-17T08:30:00.000Z" }`. Chuyển `Submission` (và `Group` nếu là bài nhóm) sang `GRADED`, ghi audit `grade.finalized`.

#### `GET /submissions/:id/grade`
- **Quyền**: `submission.view`. Bài nộp phải ở trạng thái `GRADED` hoặc `ARCHIVED` (nếu chưa chốt trả `422 grade_not_ready`).
- **Phản hồi**: `200 OK` `{ "submissionId": 10, "assessmentId": 4, "totalPoints": 8.5, "items": [...] }`. Sinh viên chỉ nhận các tiêu chí chung của nhóm (`memberId === null`) và tiêu chí cá nhân của chính mình (`memberId === actor.id`).

---

### 2.5. Nhóm Kho bài ẩn danh (`Archive`) & Nhật ký (`Audit`)

#### `GET /submissions/:id/archive-consent`
- **Quyền**: `submission.view`.
- **Phản hồi**: `200 OK` `{ myConsent, consentedCount, requiredCount, allConsented, archiveEntryId, unpublishedAt }`.

#### `POST /submissions/:id/archive-consent`
- **Quyền**: Chỉ tác giả bài nộp (`403 not_submission_owner` nếu không phải sinh viên nộp bài hoặc thành viên nhóm).
- **Body**: `{ "consent": true }` (hoặc `false` để rút lại sự đồng ý).
- **Phản hồi**: `200 OK` `{ submissionId, userId, consent, allConsented }`. Nếu `consent: false` trên bài đang ở kho, hệ thống gỡ bài ngay lập tức (`unpublishedAt = now()`) và trả trạng thái bài nộp/nhóm về `GRADED` trong cùng giao dịch. Ghi audit `archive.consent_changed`.

#### `POST /submissions/:id/archive/preview`
- **Quyền**: `can(actor, 'archive.publish', ...)` — giảng viên dạy lớp, bài đã chấm (`403 not_graded`) và đủ 100% tác giả đồng ý (`403 consent_missing`).
- **Phản hồi**: `200 OK` `{ "text": "<văn bản đã ẩn danh>", "previewSha256": "<64 ký tự hex>", "replaced": 4 }` (chỉ đọc và tính toán, không ghi DB).

#### `POST /submissions/:id/archive/publish`
- **Quyền**: `archive.publish`.
- **Body**: `{ "previewSha256": "<64 ký tự hex từ bước preview>", "gradeBand": "GIOI" }` (`gradeBand`: `GIOI | KHA | TB`).
- **Phản hồi**: `201 Created` `{ "submissionId": 10, "status": "ARCHIVED", "entryId": 17 }`. Nếu văn bản bài nộp/tên tác giả thay đổi làm lệch mã băm so với lúc xem trước → `409 preview_stale`. Ghi audit `archive.published`.

#### `DELETE /archive/:id`
- **Quyền**: `can(actor, 'archive.unpublish', ...)` — `ADMIN` (toàn trường) hoặc `SENIOR_TEACHER` cùng khoa.
- **Phản hồi**: `200 OK` `{ "id": 17, "unpublishedAt": "2026-12-17T09:00:00.000Z" }`. Ghi audit `archive.unpublished`.

#### `POST /archive/search`
- **Quyền**: `can(actor, 'archive.search')` — chỉ `TEACHER` và `SENIOR_TEACHER` (luôn khoá phạm vi vào `[actor.departmentId]`).
- **Body**: `{ "query": "thiết kế cơ sở dữ liệu thư viện", "k": 5 }` (`query`: `1..500` ký tự; `k`: `1..20`, mặc định `5`).
- **Phản hồi**: `200 OK`
  ```json
  {
    "indexSha256": "9f8e7d...",
    "hits": [
      {
        "archive_id": 1,
        "chunk_id": "a1-000",
        "title": "Hệ thống quản lý thư viện đại học",
        "course_code": "INT3110",
        "term": "2025-1",
        "score": 0.032787,
        "text": "..."
      }
    ]
  }
  ```
  Ghi audit `archive.searched`. Nếu `services/ai` không sẵn sàng → `503 service_unavailable`.

#### `GET /archive`
- **Quyền**: `archive.search` (`TEACHER`, `SENIOR_TEACHER`).
- **Query**: `?limit=20` (`1..50`).
- **Phản hồi**: `200 OK` — mảng `ArchiveListItem[]` (`[{ id, title, courseCode, term, gradeBand, publishedAt }]`) đang hoạt động trong khoa của người gọi.

#### `GET /audit`
- **Quyền**: `can(actor, 'audit.view', ...)` — `ADMIN` (toàn trường) hoặc `SENIOR_TEACHER` (chỉ các dòng thuộc khoa mình).
- **Query**: `?limit=20&cursor=<chuỗi BigInt id>`
- **Phản hồi**: `200 OK` (`Page<AuditRowOut>`)
  ```json
  {
    "items": [
      {
        "id": "42",
        "actorId": 3,
        "actorName": "Nguyễn Thị Lan",
        "action": "grade.finalized",
        "entityType": "assessment",
        "entityId": 4,
        "departmentId": 1,
        "meta": { "assessmentId": 4, "submissionId": 10 },
        "createdAt": "2026-12-17T08:30:00.000Z"
      }
    ],
    "nextCursor": null
  }
  ```

---

## 3. Danh mục HTTP Endpoints nội bộ của `services/ai`

Trình duyệt không bao giờ gọi trực tiếp `services/ai`. Ngoài `GET /health`, mọi route đều bắt buộc có header `x-internal-token: <AI_INTERNAL_TOKEN>`.

### `GET /health`
- **Xác thực**: Công khai (dùng cho Docker Compose healthcheck).
- **Chức năng**: Mở kết nối `psycopg` dưới role `ai_reader` (timeout `2s`) và chạy `SELECT 1 FROM archive_entries LIMIT 1`.
- **Phản hồi**: `200 OK` `{ "status": "ok" }` hoặc `503 service_unavailable`.

### `POST /archive/search`
- **Xác thực**: Header `x-internal-token`.
- **Body**:
  ```json
  {
    "query": "phân tích yêu cầu phi chức năng",
    "department_ids": [1],
    "mode": "hybrid",
    "k": 5
  }
  ```
  (`mode`: `"bm25" | "vector" | "hybrid"`, mặc định `"hybrid"`; `k`: `1..20`, mặc định `5`).
- **Xử lý**: Kiểm tra `archive_signature()`, dựng/tái dùng `ArchiveIndex`, lọc cứng `chunk.department_id in department_ids` trước khi xếp hạng BM25 + Vector + RRF (`K_RRF = 60`, `TOP_N = 50`).
- **Phản hồi**: `200 OK` `{ "index_sha256": "...", "hits": [{ archive_id, chunk_id, title, course_code, term, score, text }] }`.

### `POST /assess/draft`
- **Xác thực**: Header `x-internal-token`.
- **Body (`DraftRequest`)**:
  - `group_ref`: chuỗi định danh ẩn danh (`sub-<submissionId>`).
  - `rubric`: mảng `1..20` tiêu chí (`key` khớp `^[a-z0-9_]{2,40}$`, `title`, `description`, `max_points` trong `(0, 100]`, `scope`: `"group" | "individual"`).
  - `members`: mảng `1..12` thành viên chỉ mang bí danh `ref` khớp `^SV\d{1,2}$`, `verified_share` (`0..1`) và `flags`.
  - `evidence`: mảng tối đa `200` mục (`id` nguyên — âm cho đoạn bài nộp `SUBMISSION`, dương cho minh chứng nhóm; `member_ref`; `task_title`; `kind`; `text` tối đa `4000` ký tự đã ẩn danh).
- **Xử lý**: Chạy provider (`stub` hoặc `ollama`) 2 lượt cho từng cặp `(criterion, member_ref)` và chấm độ tin cậy bằng `score_item()` / `needs_review()`.
- **Phản hồi**: `200 OK` (`DraftResponse`: `{ provider, model, items: [{ criterion_key, member_ref, suggested_points, rationale, citations, confidence, needs_human_review, reasons }] }`), hoặc `503 service_unavailable` (`details: { "service": "llm" }`) khi kết nối tới Ollama gặp lỗi HTTP/timeout.
