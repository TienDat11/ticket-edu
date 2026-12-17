import { describe, expect, it } from 'vitest';
import { AppError } from '#src/common/app-error';
import { DENY_REASONS, ERRORS, ErrorCode } from '#src/common/error-codes';

describe('AppError', () => {
  it('takes status and Vietnamese message from the ERRORS table', () => {
    const err = new AppError(ErrorCode.VERSION_CONFLICT, { currentVersion: 3 });
    expect(err.status).toBe(409);
    expect(err.toBody()).toEqual({
      code: 'version_conflict',
      message: ERRORS.version_conflict.message,
      details: { currentVersion: 3 },
    });
  });

  it('uses 422 for business rules, 409 for duplicates and 403 for every deny reason', () => {
    expect(new AppError(ErrorCode.ITEMS_PENDING).status).toBe(422);
    expect(new AppError(ErrorCode.DUPLICATE_EVIDENCE).status).toBe(409);
    for (const reason of DENY_REASONS) {
      expect(new AppError(reason).status).toBe(403);
    }
    expect(new AppError(ErrorCode.NOT_FOUND).toBody()).not.toHaveProperty('details');
  });

  it('has a Vietnamese message for every code', () => {
    for (const { message } of Object.values(ERRORS)) {
      expect(message.length).toBeGreaterThan(5);
    }
  });
});
