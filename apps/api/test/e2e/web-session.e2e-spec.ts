import { describe, expect, it } from 'vitest';
import { USERS, page } from './helpers';

// Khung giao diện T13 chạy cùng stack (API + web): cần `npm run dev`/build của cả hai.
describe('phiên đăng nhập trên web (T13)', () => {
  it('guest is redirected to the login page', async () => {
    const res = await page(null, '/');
    expect(res.status).toBe(307);
    expect(res.location?.endsWith('/dang-nhap')).toBe(true);
  });

  it('login page shows the email field', async () => {
    const res = await page(null, '/dang-nhap');
    expect(res.status).toBe(200);
    expect(res.html).toContain('Email trường');
    expect(res.html).toContain('name="email"');
  });

  it('signed-in student sees name and role in the top bar', async () => {
    const res = await page(USERS.an, '/');
    expect(res.status).toBe(200);
    expect(res.html).toContain('Lê Văn An');
    expect(res.html).toContain('Sinh viên');
    expect(res.html).not.toContain('Hàng chờ chấm');
  });

  it('unknown page shows the friendly 404', async () => {
    const res = await page(null, '/trang-khong-ton-tai-e2e');
    expect(res.status).toBe(404);
    expect(res.html).toContain('Không tìm thấy trang này.');
    expect(res.html).toContain('Về trang chính');
  });
});
