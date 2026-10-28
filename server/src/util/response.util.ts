import type { Response } from 'express';

interface Payload {
    success: boolean;
    message?: string;
    auth?: unknown;
    data?: unknown;
    error?: unknown;
}

class ResponseBuilder {
    private response: Response;
    private statusCode?: number;
    private payload: Payload;

    constructor(response: Response, success: boolean) {
        this.response = response;
        this.payload = { success };
    }

    code(code?: number): this {
        if (code) this.statusCode = code;
        return this;
    }

    message(message?: string): this {
        if (message) this.payload.message = message;
        return this;
    }

    auth(auth?: unknown): this {
        if (auth) this.payload.auth = auth;
        return this;
    }

    data(data?: unknown): this {
        if (data) this.payload.data = data;
        return this;
    }

    error(error?: unknown): this {
        if (error) this.payload.error = error;
        return this;
    }

    send(): Response {
        return this.response.status(this.statusCode as number).json(this.payload);
    }
}

export const sendSuccess = (response: Response): ResponseBuilder => new ResponseBuilder(response, true).code(200);
export const sendError = (response: Response): ResponseBuilder => new ResponseBuilder(response, false).code(500);

export const compact = <T extends object>(obj: T): Partial<T> =>
    Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null && v !== undefined)) as Partial<T>;
