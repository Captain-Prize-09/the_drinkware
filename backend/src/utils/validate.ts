import type { Request } from 'express';
import type { ZodTypeAny, z } from 'zod';
import { badRequest } from './httpError.js';

function parse<S extends ZodTypeAny>(schema: S, value: unknown): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw badRequest('Some fields are invalid.', result.error.flatten());
  }
  return result.data;
}

export const body = <S extends ZodTypeAny>(req: Request, schema: S) => parse(schema, req.body);
export const query = <S extends ZodTypeAny>(req: Request, schema: S) => parse(schema, req.query);
export const params = <S extends ZodTypeAny>(req: Request, schema: S) => parse(schema, req.params);
