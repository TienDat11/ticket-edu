'use client';

import { useActionState } from 'react';
import { loginAction } from '@/app/dang-nhap/actions';
import { INITIAL_FORM_STATE, type FormState } from '@/lib/form-state';
import { Alert, Button, Field } from '@/ui';

/** Có lỗi theo ô thì hiện Alert đỏ; thông báo thường (vd đăng nhập thử tắt) hiện Alert info. */
function alertTone(state: FormState): 'error' | 'info' {
  return Object.keys(state.fields).length > 0 ? 'error' : 'info';
}

export function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, INITIAL_FORM_STATE);
  return (
    <form action={formAction}>
      <Field
        label="Email trường"
        name="email"
        type="email"
        autoComplete="email"
        required
        error={state.fields.email}
      />
      {state.message !== null && <Alert tone={alertTone(state)}>{state.message}</Alert>}
      <Button type="submit" variant="primary" busy={pending} busyLabel="Đang đăng nhập…">
        Đăng nhập
      </Button>
    </form>
  );
}
