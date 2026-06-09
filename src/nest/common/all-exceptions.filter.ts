import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import type { Request, Response } from "express";

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
    private readonly logger = new Logger(AllExceptionsFilter.name);

    catch(exception: unknown, host: ArgumentsHost): void {
        const ctx = host.switchToHttp();
        const res = ctx.getResponse<Response>();
        const req = ctx.getRequest<Request>();

        const status = exception instanceof HttpException
            ? exception.getStatus()
            : HttpStatus.INTERNAL_SERVER_ERROR;

        let body: Record<string, unknown> = { error: "Internal server error" };
        if (exception instanceof HttpException) {
            const r = exception.getResponse();
            body = typeof r === "string" ? { error: r } : (r as Record<string, unknown>);
        } else if (exception instanceof Error) {
            this.logger.error(`${req.method} ${req.url} ${exception.message}`, exception.stack);
            body = { error: process.env.NODE_ENV === "production" ? "Internal server error" : exception.message };
        }
        res.status(status).json(body);
    }
}
