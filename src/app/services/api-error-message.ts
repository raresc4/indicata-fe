import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '../models/project.model';

export const UNREACHABLE_SERVER_MESSAGE =
  "Can't reach the server. Check your connection and try again.";

export function apiErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) {
    return fallback;
  }
  if (error.status === 0) {
    return UNREACHABLE_SERVER_MESSAGE;
  }
  const body = error.error as Partial<ApiError> | null;
  const message = body?.error?.message;
  if (typeof message === 'string' && message.trim().length > 0) {
    return message;
  }
  return fallback;
}
