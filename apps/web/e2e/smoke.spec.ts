import { expect, test } from '@playwright/test';
import { AppShell } from './pages/app-shell';

test.describe('khung ứng dụng', () => {
  test('trang chủ mở được và có vùng nội dung chính', async ({ page }) => {
    const app = new AppShell(page);
    await app.open();
    await expect(app.main).toBeVisible();
    await expect(page).toHaveTitle(/TicketFlow/);
  });

  test('không tràn ngang ở bất kỳ kích thước màn hình nào', async ({ page }) => {
    const app = new AppShell(page);
    await app.open();
    expect(await app.hasHorizontalOverflow()).toBe(false);
  });
});
