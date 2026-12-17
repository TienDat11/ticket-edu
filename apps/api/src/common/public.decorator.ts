import { SetMetadata } from '@nestjs/common';

// Route công khai (không cần Bearer token). Guard toàn cục đọc metadata này.
export const IS_PUBLIC_KEY = 'isPublic';

export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true);
