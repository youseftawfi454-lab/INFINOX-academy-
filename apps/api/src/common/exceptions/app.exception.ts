import { HttpException, HttpStatus } from '@nestjs/common';

export interface AppExceptionOptions {
  code: string;
  title: string;
  detail: string;
  status: HttpStatus;
  type?: string;
  invalidParams?: Array<{ name: string; reason: string }>;
}

export class AppException extends HttpException {
  public readonly code: string;
  public readonly title: string;
  public readonly detail: string;
  public readonly type: string;
  public readonly invalidParams?: Array<{ name: string; reason: string }>;

  constructor(options: AppExceptionOptions) {
    super(
      {
        code: options.code,
        title: options.title,
        detail: options.detail,
        type: options.type ?? `https://academy.infinox.com/problems/${options.code.toLowerCase()}`,
        invalidParams: options.invalidParams,
      },
      options.status,
    );
    this.code = options.code;
    this.title = options.title;
    this.detail = options.detail;
    this.type = options.type ?? `https://academy.infinox.com/problems/${options.code.toLowerCase()}`;
    this.invalidParams = options.invalidParams;
  }
}
