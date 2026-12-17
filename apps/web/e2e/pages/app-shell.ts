import type { Locator, Page } from '@playwright/test';

/**
 * Page Object chung: test KHÔNG gọi page.locator('css') trực tiếp, chỉ dùng hàm ở đây.
 * Tìm phần tử theo vai trò và nhãn tiếng Việt, đúng như người dùng nhìn thấy.
 */
export class AppShell {
  readonly main: Locator;

  constructor(protected readonly page: Page) {
    this.main = page.getByRole('main');
  }

  async open(path = '/'): Promise<void> {
    await this.page.goto(path);
  }

  button(name: string): Locator {
    return this.page.getByRole('button', { name });
  }

  field(label: string): Locator {
    return this.page.getByLabel(label);
  }

  /** Tìm thông báo trong vùng nội dung chính (bỏ qua __next-route-announcer__ rỗng ngoài main). */
  alert(): Locator {
    return this.main.getByRole('alert');
  }

  async hasHorizontalOverflow(): Promise<boolean> {
    return this.page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
  }
}
