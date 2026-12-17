// Phiên đăng nhập phía server: đọc cookie, gọi API kèm token, đẩy khách về trang đăng nhập.
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ApiError, apiFetch } from '@/lib/api-client';
import { SESSION_COOKIE } from '@/lib/constants';
import type { Role } from '@/lib/nav';

/** User đã đăng nhập, đúng shape trả về từ GET /me của API. */
export type Me = {
  id: number;
  email: string;
  displayName: string;
  role: Role;
  departmentId: number | null;
};

/** Token phiên trong cookie; null khi chưa đăng nhập. */
export async function readToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value ?? null;
}

/** Gọi API kèm Authorization: Bearer. Không có token hoặc token hết hạn (401) -> về trang đăng nhập. */
export async function authedFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await readToken();
  if (token === null) {
    redirect('/dang-nhap');
  }
  const headers = new Headers(init.headers);
  headers.set('authorization', `Bearer ${token}`);
  try {
    return await apiFetch<T>(path, { ...init, headers });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      redirect('/dang-nhap');
    }
    throw err;
  }
}

/** User hiện tại của phiên; khách bị redirect sang /dang-nhap. */
export async function requireUser(): Promise<Me> {
  return authedFetch<Me>('/me');
}

/** Kiểm tra vai trò có được vào trang không; trang tự quyết hiển thị Forbidden hay nội dung. */
export async function requireRole(roles: readonly Role[]): Promise<{ me: Me; allowed: boolean }> {
  const me = await requireUser();
  return { me, allowed: roles.includes(me.role) };
}
