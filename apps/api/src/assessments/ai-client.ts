// Hợp đồng api -> ai, khớp services/ai/ai/assess/schemas.py.
// API CHỈ gửi bí danh SV1, SV2...; model không bao giờ thấy tên thật.

export const AI_CLIENT = Symbol('AI_CLIENT');

// Nháp chấm chạy hai lượt mỗi tiêu chí để đối chiếu, nên giới hạn rộng; quá hạn coi như AI hỏng.
export const AI_TIMEOUT_MS = 60_000;

export type Criterion = {
  key: string;
  title: string;
  description: string;
  max_points: number;
  scope: 'group' | 'individual';
};

export type MemberIn = {
  ref: string;
  verified_share: number;
  flags: string[];
};

export type EvidenceKindIn = 'NOTE' | 'LINK' | 'FILE' | 'MEETING' | 'SUBMISSION';

export type EvidenceItem = {
  id: number;
  member_ref: string;
  task_title: string | null;
  kind: EvidenceKindIn;
  text: string;
};

export type DraftRequest = {
  group_ref: string;
  rubric: Criterion[];
  members: MemberIn[];
  evidence: EvidenceItem[];
};

export type DraftItem = {
  criterion_key: string;
  member_ref: string | null;
  suggested_points: number | null;
  rationale: string;
  citations: number[];
  confidence: number;
  needs_human_review: boolean;
  reasons: string[];
};

export type DraftResponse = {
  provider: string;
  model: string;
  items: DraftItem[];
};

/** Phụ thuộc duy nhất của AssessmentsService vào AI: test thay được bằng bản giả. */
export type AiClient = {
  draft(body: DraftRequest): Promise<DraftResponse>;
};
