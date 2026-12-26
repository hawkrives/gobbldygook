let areasLoad: Promise<unknown> = Promise.resolve()

/** Records the download that areasSettled waits for. */
export function trackAreasLoad(load: Promise<unknown>): void {
  // whoever started the download reports its errors
  areasLoad = load.catch(() => {})
}

/**
 * Resolves once the areas of study have finished downloading, whether or not
 * it worked. Resolves right away if no download has started.
 */
export async function areasSettled(): Promise<void> {
  await areasLoad
}
