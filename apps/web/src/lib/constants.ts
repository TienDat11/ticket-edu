// Mọi nhãn tiếng Việt và hằng số giao diện ở MỘT chỗ. Component không tự viết chữ cho trạng thái.
// Khoá của từng bảng khớp đúng enum trong prisma/schema.prisma; thiếu khoá là lỗi biên dịch.

export const MIN_SUBMISSION_CHARS = 200;
export const SESSION_COOKIE = 'tfe_token';
export const SESSION_MAX_AGE_S = 8 * 60 * 60;

export const ROLE_LABEL = {
  STUDENT: 'Sinh viên',
  TEACHER: 'Giảng viên',
  SENIOR_TEACHER: 'Trưởng khoa',
  ADMIN: 'Quản trị',
} as const;

export const ASSIGNMENT_KIND_LABEL = { INDIVIDUAL: 'Cá nhân', GROUP: 'Nhóm' } as const;

export const SUBMISSION_STATUS_LABEL = {
  NONE: 'Chưa nộp',
  SUBMITTED: 'Đã nộp, chờ chấm',
  GRADED: 'Đã có điểm',
  ARCHIVED: 'Đã vào kho bài',
} as const;

export const TASK_STATUS_LABEL = {
  TODO: 'Chưa làm',
  IN_PROGRESS: 'Đang làm',
  IN_REVIEW: 'Chờ nhóm xem',
  DONE: 'Xong',
} as const;

export const EVIDENCE_KIND_LABEL = {
  NOTE: 'Ghi chú',
  LINK: 'Đường dẫn',
  FILE: 'Tệp',
  MEETING: 'Buổi họp',
} as const;

export const ITEM_DECISION_LABEL = {
  PENDING: 'Chưa duyệt',
  ACCEPTED: 'Giữ điểm nháp',
  EDITED: 'Đã sửa điểm',
  MANUAL: 'Chấm tay',
} as const;

// Lý do một mục chấm nháp vào hàng chờ (khớp services/ai/ai/assess/confidence.py).
export const REVIEW_REASON_LABEL: Record<string, string> = {
  no_citation: 'Nháp không trích minh chứng nào',
  invalid_citation: 'Nháp trích minh chứng không tồn tại',
  invalid_points: 'Điểm nháp ngoài thang',
  unstable: 'Hai lần chấm nháp lệch nhiều',
  minor_variance: 'Hai lần chấm nháp lệch ít',
  single_citation: 'Chỉ dựa vào một minh chứng',
  'flag:has_disputes': 'Có minh chứng bị thành viên phản đối',
  'flag:no_verified_work': 'Thành viên chưa có việc nào được xác nhận',
};

export type TaskStatusKey = keyof typeof TASK_STATUS_LABEL;

// Chép đúng bảng TASK_TRANSITIONS từ apps/api/src/tasks/transitions.ts (T15).
export const TASK_TRANSITIONS: Readonly<Record<TaskStatusKey, readonly TaskStatusKey[]>> = {
  TODO: ['IN_PROGRESS'],
  IN_PROGRESS: ['IN_REVIEW', 'TODO'],
  IN_REVIEW: ['DONE', 'IN_PROGRESS'],
  DONE: ['IN_REVIEW'],
};

export const GRADE_BAND_LABEL = {
  GIOI: 'Giỏi',
  KHA: 'Khá',
  TB: 'Trung bình',
} as const;

export const CONTRIBUTION_FLAG_LABEL: Record<string, string> = {
  has_disputes: 'Có minh chứng bị thành viên phản đối',
  no_verified_work: 'Chưa có việc hoàn thành được bạn cùng nhóm xác nhận',
  last_minute: 'Phần lớn minh chứng nộp sát hạn chót',
  thin_evidence: 'Nhiều minh chứng quá ngắn và chưa được xác nhận',
  self_sized: 'Tự đặt độ lớn cao nhất cho việc của mình',
  peer_outlier: 'Điểm đồng đội chênh lệch lớn so với trung bình nhóm',
  dominant_member: 'Một thành viên gánh trên 60% khối lượng đã xác nhận',
  unverified_majority: 'Hơn một nửa số việc hoàn thành chưa có minh chứng xác nhận',
};

export const AUDIT_ACTION_LABEL: Record<string, string> = {
  'assignment.created': 'Giao bài tập',
  'group.created': 'Tạo nhóm',
  'task.created': 'Thêm việc trong nhóm',
  'task.updated': 'Cập nhật việc trong nhóm',
  'evidence.created': 'Ghi minh chứng',
  'evidence.duplicate_attempt': 'Ghi minh chứng bị trùng',
  'evidence.acked': 'Xác nhận chéo minh chứng',
  'submission.created': 'Nộp bài',
  'submission.updated': 'Nộp lại bài',
  'assessment.drafted': 'Tạo bản chấm nháp',
  'assessment.item_decided': 'Duyệt mục chấm',
  'grade.finalized': 'Chốt điểm',
  'archive.consent_changed': 'Cập nhật đồng ý kho bài',
  'archive.published': 'Công bố vào kho bài',
  'archive.unpublished': 'Gỡ bài khỏi kho',
  'archive.searched': 'Tìm trong kho bài',
};

/** Nhãn cho mã lạ: hiện nguyên mã thay vì để trống, để người dùng còn báo lại được. */
export function labelOf(table: Record<string, string>, key: string): string {
  return table[key] ?? key;
}
