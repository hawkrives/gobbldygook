// @vitest-environment node
import { DownloadError, watchDownloads } from "../audit-files.ts"

const respond = (
  body: string,
  init?: {
    readonly status?: number
    readonly headers?: Readonly<Record<string, string>>
  },
) =>
  watchDownloads(
    async () => Promise.resolve(new Response(body, init)),
    () => {},
  )("https://example.com/dp.json")

describe("watchDownloads", () => {
  it("passes the file on, counting its bytes", async () => {
    let bytes = 0
    const fetchFile = watchDownloads(
      async () =>
        Promise.resolve(
          new Response("hello", { headers: { "Content-Type": "text/x" } }),
        ),
      (count) => {
        bytes += count
      },
    )

    const response = await fetchFile("https://example.com/file")

    // WebAssembly won't stream a file without its type
    expect(response.headers.get("content-type")).toBe("text/x")
    expect(await response.text()).toBe("hello")
    expect(bytes).toBe(5)
  })

  it("notices when the home page stands in for a missing file", async () => {
    const headers = { "Content-Type": "text/html; charset=utf-8" }
    await expect(respond("<!doctype html>", { headers })).rejects.toThrow(
      DownloadError,
    )
  })

  it("fails on an error status", async () => {
    await expect(respond("{}", { status: 500 })).rejects.toThrow(DownloadError)
  })

  it("fails when the network does", async () => {
    const offline = watchDownloads(
      async () => Promise.reject(new TypeError("Failed to fetch")),
      () => {},
    )
    await expect(offline("https://example.com/dp.json")).rejects.toThrow(
      "Couldn't download https://example.com/dp.json",
    )
  })
})
