import type { Locator } from '@playwright/test';
import { AppShell } from './app-shell';

/** Trang /dang-nhap (T13): một ô "Email trường" và nút "Đăng nhập". */
export class LoginPage extends AppShell {
  async openLogin(): Promise<void> {
    await this.open('/dang-nhap');
  }

  emailField(): Locator {
    return this.field('Email trường');
  }

  async signIn(email: string): Promise<void> {
    await this.emailField().fill(email);
    await this.button('Đăng nhập').click();
  }
}
