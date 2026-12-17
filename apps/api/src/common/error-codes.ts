// Bảng mã lỗi DUY NHẤT của api. Phần đầu giống 00-chuan-chung.md §4; phần sau là mã riêng TicketFlow Edu.
// Thêm mã mới = thêm 1 dòng vào ERRORS (status + câu tiếng Việt) và 1 dòng vào ErrorCode. Không viết chuỗi rời.
// Quy ước: 400 = sai hình dạng; 403 = can() từ chối (code = lý do); 409 = trùng hoặc bản cũ;
// 422 = đúng hình dạng nhưng phạm luật nghiệp vụ.

// Lý do từ chối của can() (T2). permissions.ts lấy kiểu DenyReason từ đây nên hai nơi không lệch nhau.
export const DENY_REASONS = [
  'forbidden_role',
  'not_in_department',
  'not_course_teacher',
  'not_group_member',
  'not_group_leader',
  'not_task_owner',
  'own_evidence',
  'group_locked',
  'not_enrolled',
  'not_submission_owner',
  'not_graded',
  'consent_missing',
] as const;

export type DenyReason = (typeof DENY_REASONS)[number];

export const ERRORS = {
  validation_error: { status: 400, message: 'Dữ liệu gửi lên chưa hợp lệ.' },
  unauthenticated: { status: 401, message: 'Bạn cần đăng nhập.' },
  forbidden: { status: 403, message: 'Bạn không có quyền làm việc này.' },
  not_found: { status: 404, message: 'Không tìm thấy dữ liệu.' },
  conflict: { status: 409, message: 'Dữ liệu bị trùng.' },
  version_conflict: {
    status: 409,
    message: 'Dữ liệu vừa được người khác sửa. Hãy tải lại rồi thử lại.',
  },
  precondition_required: { status: 428, message: 'Thiếu phiên bản dữ liệu (header If-Match).' },
  rate_limited: { status: 429, message: 'Bạn thao tác quá nhanh, thử lại sau ít giây.' },
  internal_error: { status: 500, message: 'Có lỗi phía máy chủ. Thử lại sau.' },
  service_unavailable: {
    status: 503,
    message: 'Máy chủ tạm thời không phục vụ được. Thử lại sau.',
  },

  // 403: lý do từ chối của can()
  forbidden_role: { status: 403, message: 'Vai trò của bạn không được làm việc này.' },
  not_in_department: { status: 403, message: 'Bạn không thuộc khoa này.' },
  not_course_teacher: { status: 403, message: 'Bạn không dạy lớp học phần này.' },
  not_group_member: { status: 403, message: 'Bạn không ở trong nhóm này.' },
  not_group_leader: { status: 403, message: 'Chỉ nhóm trưởng mới làm được việc này.' },
  not_task_owner: { status: 403, message: 'Việc này không giao cho bạn.' },
  own_evidence: { status: 403, message: 'Bạn không tự xác nhận minh chứng của chính mình.' },
  group_locked: { status: 403, message: 'Nhóm đã khoá, không sửa được nữa.' },
  not_enrolled: { status: 403, message: 'Bạn chưa có tên trong lớp học phần này.' },
  not_submission_owner: { status: 403, message: 'Bài nộp này không phải của bạn hay nhóm bạn.' },
  not_graded: { status: 403, message: 'Bài chưa chấm xong nên chưa đưa vào kho được.' },
  consent_missing: { status: 403, message: 'Chưa đủ thành viên đồng ý đưa bài vào kho.' },

  // 409: trùng hoặc bản cũ
  duplicate_evidence: { status: 409, message: 'Minh chứng này đã được ghi trước đó.' },
  preview_stale: {
    status: 409,
    message: 'Bản xem trước đã cũ vì dữ liệu vừa đổi. Hãy xem lại rồi chốt.',
  },

  // 422: luật nghiệp vụ
  already_graded: { status: 422, message: 'Bài này đã chốt điểm.' },
  items_pending: { status: 422, message: 'Còn mục chấm chưa duyệt, chưa chốt điểm được.' },
  grade_not_ready: { status: 422, message: 'Bài chưa có điểm chính thức.' },
  not_group_assignment: { status: 422, message: 'Bài tập này không làm theo nhóm.' },
  nothing_to_accept: { status: 422, message: 'Không có gì để chấp nhận.' },
  invalid_transition: { status: 422, message: 'Không chuyển việc sang trạng thái này được.' },
  assignee_required: { status: 422, message: 'Cần có người nhận việc trước khi bắt đầu.' },
  member_not_enrolled: { status: 422, message: 'Có thành viên chưa có tên trong lớp học phần.' },
  assignee_not_member: { status: 422, message: 'Người nhận việc phải là thành viên nhóm.' },
  task_not_in_group: { status: 422, message: 'Việc này không thuộc nhóm đã chọn.' },
} as const satisfies Record<string, { status: number; message: string }>;

export type ErrorCodeValue = keyof typeof ERRORS;

// Biên dịch báo lỗi nếu một lý do từ chối thiếu dòng trong ERRORS hoặc có status khác 403.
export const DENY_ERRORS: Readonly<
  Record<DenyReason, { readonly status: 403; readonly message: string }>
> = ERRORS;

export const ErrorCode = {
  VALIDATION_ERROR: 'validation_error',
  UNAUTHENTICATED: 'unauthenticated',
  FORBIDDEN: 'forbidden',
  NOT_FOUND: 'not_found',
  CONFLICT: 'conflict',
  VERSION_CONFLICT: 'version_conflict',
  PRECONDITION_REQUIRED: 'precondition_required',
  RATE_LIMITED: 'rate_limited',
  INTERNAL_ERROR: 'internal_error',
  SERVICE_UNAVAILABLE: 'service_unavailable',
  DUPLICATE_EVIDENCE: 'duplicate_evidence',
  PREVIEW_STALE: 'preview_stale',
  ALREADY_GRADED: 'already_graded',
  ITEMS_PENDING: 'items_pending',
  GRADE_NOT_READY: 'grade_not_ready',
  NOT_GROUP_ASSIGNMENT: 'not_group_assignment',
  NOTHING_TO_ACCEPT: 'nothing_to_accept',
  INVALID_TRANSITION: 'invalid_transition',
  ASSIGNEE_REQUIRED: 'assignee_required',
  MEMBER_NOT_ENROLLED: 'member_not_enrolled',
  ASSIGNEE_NOT_MEMBER: 'assignee_not_member',
  TASK_NOT_IN_GROUP: 'task_not_in_group',
} as const satisfies Record<string, ErrorCodeValue>;

export type ErrorBody = {
  code: ErrorCodeValue;
  message: string;
  details?: Record<string, unknown>;
};
