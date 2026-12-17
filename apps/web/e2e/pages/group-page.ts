import type { Locator } from '@playwright/test';
import { AppShell } from './app-shell';

/** Trang /nhom/[id] (T15): bảng việc theo cột trạng thái, minh chứng, đóng góp. */
export class GroupPage extends AppShell {
  async openGroup(id: number): Promise<void> {
    await this.open(`/nhom/${id}`);
  }

  /** Mỗi cột việc là một vùng có tên đúng nhãn trạng thái (TASK_STATUS_LABEL). */
  taskColumn(statusLabel: string): Locator {
    return this.page.getByRole('region', { name: statusLabel });
  }

  async addTask(title: string): Promise<void> {
    await this.field('Tên việc').fill(title);
    await this.button('Thêm việc').click();
  }

  async addEvidence(kindLabel: string, body: string): Promise<void> {
    await this.field('Loại minh chứng').selectOption({ label: kindLabel });
    await this.field('Nội dung minh chứng').fill(body);
    await this.button('Thêm minh chứng').click();
  }
}
