'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ApiError, apiFetch } from '@/lib/api-client';
import { SESSION_COOKIE, SESSION_MAX_AGE_S } from '@/lib/constants';
import { homeFor, type Role } from '@/lib/nav';
import type { FormState } from '@/lib/form-state';

type LoginBody = { token: string; user: { role: Role } };

const LOGIN_OFF_MESSAGE = 'Đăng nhập thử đang tắt';

/** Đăng nhập thử: đổi email lấy token, cài cookie phiên rồi về trang chủ theo vai trò. */
export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const emailValue = formData.get('email');
  const email = typeof emailValue === 'string' ? emailValue : '';
  try {
    const body = await apiFetch<LoginBody>('/auth/dev-login', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    const store = await cookies();
    store.set(SESSION_COOKIE, body.token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: SESSION_MAX_AGE_S,
      path: '/',
    });
    redirect(homeFor(body.user.role));
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        // Email lạ: lỗi nằm dưới ô email, không nói email nào có trong hệ thống.
        return { ok: false, message: null, fields: { email: err.message } };
      }
      if (err.status === 404) {
        return { ok: false, message: LOGIN_OFF_MESSAGE, fields: {} };
      }
    }
    throw err;
  }
}
