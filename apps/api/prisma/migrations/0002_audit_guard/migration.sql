-- Viết tay. audit_log chỉ được INSERT: UPDATE/DELETE/TRUNCATE bị từ chối ở tầng DB, kể cả từ code của app.
CREATE OR REPLACE FUNCTION audit_log_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only' USING ERRCODE = 'insufficient_privilege';
END;
$$;

-- FOR EACH STATEMENT: chặn cả khi câu lệnh không khớp dòng nào (bảng rỗng).
CREATE TRIGGER audit_log_append_only
  BEFORE UPDATE OR DELETE OR TRUNCATE ON "audit_log"
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_append_only();

-- Service ai chỉ được đọc kho bài đã công bố (đã ẩn danh). Role do infra/postgres/10-ai-reader.sh tạo;
-- DO block để migrate không vỡ khi role chưa có (vd DB test tạo tay).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ai_reader') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA public TO ai_reader';
    EXECUTE 'GRANT SELECT ON "archive_entries" TO ai_reader';
  END IF;
END
$$;
