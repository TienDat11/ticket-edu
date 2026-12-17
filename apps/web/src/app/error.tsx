'use client';

import { Button } from '@/ui';

/** Boundary lỗi toàn khung: luôn cho người dùng thử lại thay vì thấy trang trắng. */
export default function ErrorPage({
  error: _error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section>
      <h1>Có lỗi khi tải trang.</h1>
      <Button variant="primary" onClick={reset}>
        Thử lại
      </Button>
    </section>
  );
}
