// Logic thuần: vai trò -> menu điều hướng. Không import React/Next (đăng ký trong PURE_FILES của eslint).

export type Role = 'STUDENT' | 'TEACHER' | 'SENIOR_TEACHER' | 'ADMIN';

export type NavItem = { href: string; label: string; roles: readonly Role[] };

/** Mọi mục điều hướng của khung ứng dụng; thứ tự chính là thứ tự hiện trên thanh nav. */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: '/', label: 'Bài của tôi', roles: ['STUDENT'] },
  { href: '/giang-vien', label: 'Lớp của tôi', roles: ['TEACHER', 'SENIOR_TEACHER'] },
  { href: '/giang-vien/hang-cho', label: 'Hàng chờ chấm', roles: ['TEACHER', 'SENIOR_TEACHER'] },
  { href: '/kho-bai', label: 'Kho bài khoá trước', roles: ['TEACHER', 'SENIOR_TEACHER'] },
  { href: '/nhat-ky', label: 'Nhật ký', roles: ['SENIOR_TEACHER', 'ADMIN'] },
];

/** Các mục vai trò này được thấy trên thanh điều hướng. */
export function navFor(role: Role): readonly NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

/** Trang đầu tiên sau khi đăng nhập, theo vai trò. */
export function homeFor(role: Role): string {
  const home: Record<Role, string> = {
    STUDENT: '/',
    TEACHER: '/giang-vien',
    SENIOR_TEACHER: '/giang-vien',
    ADMIN: '/nhat-ky',
  };
  return home[role];
}
