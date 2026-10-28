import type { Router, RequestHandler } from 'express';
import { safeRouter } from './error.middleware';

type GroupFn = (r: Router) => void;

export function group(prefix: string, middleware: RequestHandler, fn: GroupFn): Router;
export function group(prefix: string, fn: GroupFn): Router;
export function group(middleware: RequestHandler, fn: GroupFn): Router;
export function group(...args: unknown[]): Router {
    let prefix = '';
    let middleware: RequestHandler | null = null;
    let fn: GroupFn;

    if (typeof args[0] === 'string') {
        prefix = args[0];
        if (args.length === 3) {
            middleware = args[1] as RequestHandler;
            fn = args[2] as GroupFn;
        } else {
            fn = args[1] as GroupFn;
        }
    } else {
        middleware = args[0] as RequestHandler;
        fn = args[1] as GroupFn;
    }

    const r = safeRouter();
    if (middleware) r.use(middleware);
    fn(r);

    if (!prefix) return r;

    const outer = safeRouter();
    outer.use(prefix, r);
    return outer;
}
