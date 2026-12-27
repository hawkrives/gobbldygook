/** A file is missing, or the network failed. */
export class DownloadError extends Error {
  override name = "DownloadError"
}

type Fetch = typeof fetch

/**
 * Wrap `fetch` to count bytes as they arrive, and to fail on missing files.
 * The site answers those with its home page and a status of 200.
 */
export function watchDownloads(
  fetchFile: Fetch,
  onBytes: (count: number) => void,
): Fetch {
  return async (input, init) => {
    const url = input instanceof Request ? input.url : String(input)

    let response: Response
    try {
      response = await fetchFile(input, init)
    } catch (error) {
      throw new DownloadError(`Couldn't download ${url}`, { cause: error })
    }

    const isPage = response.headers.get("content-type")?.includes("text/html")
    if (!response.ok || isPage === true || !response.body) {
      throw new DownloadError(`${url} is missing`)
    }

    const counter = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        onBytes(chunk.byteLength)
        controller.enqueue(chunk)
      },
    })
    return new Response(response.body.pipeThrough(counter), {
      status: response.status,
      headers: response.headers,
    })
  }
}
