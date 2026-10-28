export interface HttpError extends Error {
    code?: number;
}

export const err = (message: string, code?: number, extra?: Record<string, unknown>): HttpError =>
    Object.assign(new Error(message), { code, ...extra }) as HttpError;
