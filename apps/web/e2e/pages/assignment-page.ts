import type { Locator } from '@playwright/test';
import { AppShell } from './app-shell';

/** Trang /bai-tap/[id] của sinh viên (T14): đề, rubric, form nộp bài. */
export class AssignmentPage extends AppShell {
  async openAssignment(id: number): Promise<void> {
    await this.open(`/bai-tap/${id}`);
  }

  answerField(): Locator {
    return this.field('Bài làm');
  }

  submitButton(): Locator {
    return this.button('Nộp bài');
  }

  resubmitButton(): Locator {
    return this.button('Nộp lại');
  }

  charCounter(): Locator {
    return this.main.getByText(/^Đã viết \d+\/200 ký tự tối thiểu$/u);
  }
}
