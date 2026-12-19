import type { Metadata } from 'next';
import { LoginForm } from '@/app/dang-nhap/LoginForm';

export const metadata: Metadata = { title: 'Đăng nhập — TicketFlow Edu' };

/** Trang đăng nhập: bìa trái là bản vẽ dụng cụ lưu trữ, bìa phải là ô email duy nhất. */
export default function LoginPage() {
  return (
    <>
      <header className="topbar">
        <div className="topbarInner">
          <span className="brand">TicketFlow Edu</span>
        </div>
      </header>
      <main className="authMain">
        <div className="authSplit">
          <section className="authHero">
            <h1 className="authStatement">Mọi bài tập, một nơi lưu giữ.</h1>
            <p className="authLede">
              Nộp bài cá nhân, chia việc nhóm và ghi minh chứng — tất cả nằm trong cùng một hồ sơ
              học phần.
            </p>
            <ul className="authFacts">
              <li>Minh chứng có xác nhận chéo của thành viên trong nhóm.</li>
              <li>AI chỉ nháp điểm, giảng viên duyệt từng mục rồi mới chốt.</li>
              <li>Kho bài khoá trước được ẩn danh trước khi đưa vào tra cứu.</li>
            </ul>
          </section>
          <section className="authPanel">
            <h2 className="authHeading">Đăng nhập</h2>
            <p className="authIntro">Dùng email trường đã cấp để vào hệ thống học tập.</p>
            <LoginForm />
          </section>
        </div>
      </main>
    </>
  );
}
