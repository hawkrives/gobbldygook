export class AuthError extends Error {}
export class NetworkError extends Error {}

// A response with a non-2xx status
export class HttpError extends Error {
  override name = "HttpError"
  readonly status: number

  constructor(status: number, statusText = "") {
    // HTTP/2 responses have no status text
    super(statusText || `HTTP ${status}`)
    this.status = status
  }
}
