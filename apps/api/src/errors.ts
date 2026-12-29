import type { ContentfulStatusCode } from 'hono/utils/http-status'

/** Error response. The message is shown to the user. */
export class HttpError extends Error {
  readonly status: ContentfulStatusCode
  readonly code: string
  constructor(status: ContentfulStatusCode, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}
