import { essay, expect, test, USERS } from './fixtures';
import { AppShell } from './pages/app-shell';
import { AssignmentPage } from './pages/assignment-page';
import { GroupPage } from './pages/group-page';
import { LoginPage } from './pages/login-page';

// Hành trình của sinh viên và giảng viên, đúng chữ ở mục 4b và các ticket T13–T15 của plan P5b.

test.describe('đăng nhập và quyền', () => {
  test('khách mở trang chủ thì được đưa tới trang đăng nhập', async ({ page }) => {
    const login = new LoginPage(page);
    await login.open('/');
    await expect(page).toHaveURL(/\/dang-nhap$/u);
    await expect(login.emailField()).toBeVisible();
  });

  test('đăng nhập bằng form thì thấy tên ở thanh trên', async ({ page, api }) => {
    const { displayName } = await api.signIn(USERS.an);
    const login = new LoginPage(page);
    await login.openLogin();
    await login.signIn(USERS.an);
    await expect(page.getByRole('banner')).toContainText(displayName);
    await expect(page.getByRole('banner')).toContainText('Sinh viên');
  });

  test('email lạ thì báo lỗi ngay dưới ô', async ({ page }) => {
    const login = new LoginPage(page);
    await login.openLogin();
    await login.signIn('khong.co.ai@uni.test');
    await expect(login.emailField()).toHaveAttribute('aria-invalid', 'true');
    await expect(page).toHaveURL(/\/dang-nhap$/u);
  });

  test('sinh viên mở trang giảng viên thấy câu không dành cho vai trò', async ({
    page,
    signInAs,
  }) => {
    await signInAs(USERS.an);
    const app = new AppShell(page);
    await app.open('/giang-vien/hang-cho');
    await expect(app.alert()).toContainText('Trang này không dành cho vai trò của bạn.');
  });
});

test.describe('sinh viên nộp bài', () => {
  test('nộp bài cá nhân rồi thấy trạng thái đã nộp', async ({ page, api, signInAs }) => {
    const assignment = await api.createAssignment('INDIVIDUAL');
    await signInAs(USERS.an);
    const view = new AssignmentPage(page);
    await view.openAssignment(assignment.id);
    await view.answerField().fill(essay('thư viện'));
    await view.submitButton().click();
    await expect(view.alert()).toContainText('Đã nộp lúc');
    await page.reload();
    await expect(view.main).toContainText('Đã nộp');
    await expect(view.resubmitButton()).toBeVisible();
  });

  test('bộ đếm ký tự cho biết còn thiếu bao nhiêu', async ({ page, api, signInAs }) => {
    const assignment = await api.createAssignment('INDIVIDUAL');
    await signInAs(USERS.an);
    const view = new AssignmentPage(page);
    await view.openAssignment(assignment.id);
    await view.answerField().fill('Mới viết');
    await expect(view.charCounter()).toHaveText('Đã viết 8/200 ký tự tối thiểu');
  });

  test('nộp lại trên bản cũ thì thấy câu báo đã sửa ở nơi khác', async ({
    page,
    api,
    signInAs,
  }) => {
    const assignment = await api.createAssignment('INDIVIDUAL');
    const first = await api.submit(USERS.an, assignment.id, essay('bản một'));
    await signInAs(USERS.an);
    const view = new AssignmentPage(page);
    await view.openAssignment(assignment.id);
    await api.submit(USERS.an, assignment.id, essay('bản hai'), first.version);
    await view.answerField().fill(essay('bản ba'));
    await view.resubmitButton().click();
    await expect(view.alert()).toContainText('Bài đã được sửa ở nơi khác.');
  });

  test('thành viên không phải nhóm trưởng không thấy form nộp bài nhóm', async ({
    page,
    api,
    signInAs,
  }) => {
    const assignment = await api.createAssignment('GROUP');
    await api.createGroup(assignment);
    await signInAs(USERS.binh);
    const view = new AssignmentPage(page);
    await view.openAssignment(assignment.id);
    await expect(view.main).toContainText('Nhóm trưởng nộp bài cho cả nhóm');
    await expect(view.submitButton()).toHaveCount(0);
  });
});

test.describe('làm việc nhóm', () => {
  test('nhóm trưởng thêm việc thì việc nằm ở cột Chưa làm', async ({ page, api, signInAs }) => {
    const group = await api.createGroup(await api.createAssignment('GROUP'));
    await signInAs(USERS.an);
    const view = new GroupPage(page);
    await view.openGroup(group.id);
    await view.addTask('Vẽ sơ đồ use case');
    await expect(view.taskColumn('Chưa làm')).toContainText('Vẽ sơ đồ use case');
  });

  test('minh chứng trùng nêu tên người ghi trước', async ({ page, api, signInAs }) => {
    const group = await api.createGroup(await api.createAssignment('GROUP'));
    const { displayName } = await api.signIn(USERS.an);
    await api.addEvidence(USERS.an, group.id, 'Biên bản họp nhóm lần 1');
    await signInAs(USERS.binh);
    const view = new GroupPage(page);
    await view.openGroup(group.id);
    await view.addEvidence('Ghi chú', '  biên bản HỌP nhóm   lần 1 ');
    await expect(view.alert()).toContainText(`Minh chứng này đã có, do ${displayName} ghi lúc`);
  });
});
