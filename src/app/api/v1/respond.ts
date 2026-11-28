import { NextResponse } from 'next/server';
import type { DomainError } from '@/lib/pure/errors.ts';

/** Bentuk ralat API yang seragam: { error: { code, message, fields? } } */
export function apiError(e: Pick<DomainError, 'code' | 'status' | 'message'>, fields?: Record<string, string>) {
  return NextResponse.json({ error: { code: e.code, message: e.message, ...(fields ? { fields } : {}) } }, { status: e.status });
}
