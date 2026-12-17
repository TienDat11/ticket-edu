#!/bin/sh
# Chạy một lần khi volume Postgres mới tạo. Mật khẩu lấy từ env, không ghi vào file nào.
set -eu
: "${AI_READER_PASSWORD:?AI_READER_PASSWORD is required}"
psql -v ON_ERROR_STOP=1 -v pw="$AI_READER_PASSWORD" --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
SELECT format('CREATE ROLE ai_reader LOGIN PASSWORD %L', :'pw') \gexec
ALTER ROLE ai_reader SET default_transaction_read_only = on;
SQL
