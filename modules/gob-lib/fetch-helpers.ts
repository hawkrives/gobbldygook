import { HttpError, NetworkError } from "./errors.ts"
export function status(response: Response): Response {
  if (response.status >= 200 && response.status < 300) {
    return response
  }

  throw new HttpError(response.status, response.statusText)
}
export function classifyFetchErrors(err: Error) {
  if (err instanceof TypeError && err.message === "Failed to fetch") {
    throw new NetworkError("Failed to fetch")
  }
}
export function json(response: Response): Promise<unknown> {
  return response.json()
}
export function text(response: Response): Promise<string> {
  return response.text()
}
