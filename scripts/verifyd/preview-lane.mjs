// Builds the preview of every queued commit at once, beside the checks. A build takes seconds and says nothing about the
// checks, so nobody should wait for those to look at a page. The dashboard says what the checks think of it.

/**
 * One build at a time, and only the newest commit of a branch: a newer one takes the place of one that waits, and stops one
 * that is being built. `build(item, signal)` builds and publishes. `takeJob()` returns a function that runs the next
 * job that asks for a preview and nothing else, or null; those go first, because somebody asked for them by hand.
 */
export function createPreviewLane({ hub, build, takeJob = () => null, log = console.error }) {
  const waiting = new Map(); // By slug, and in the order in which the branches came.
  let current = null, pumping = false, closing = false;

  async function buildNext(item) {
    const { slug, sha } = item, controller = new AbortController();
    waiting.delete(slug);
    current = { slug, sha, controller };
    let failed = false;
    try {
      await hub.mark(slug, sha, 'building');
      const outcome = await build(item, controller.signal);
      failed = outcome?.status !== 'passed' || !outcome.preview;
    } catch (error) {
      failed = true;
      log(`The preview of ${slug} was not built: ${error.message}`);
    } finally { current = null; }
    // A stopped build has a newer one behind it, or the daemon is closing and builds it after the restart.
    if (failed && !controller.signal.aborted) await hub.mark(slug, sha, 'failed');
  }

  async function pump() {
    if (pumping || closing) return;
    pumping = true;
    try {
      while (!closing) {
        const job = takeJob(), [next] = waiting.values();
        if (job) await job();
        else if (next) await buildNext(next);
        else break;
      }
    } finally { pumping = false; }
  }

  return {
    pump,
    async want({ slug, branch, sha, repoPath = null }) {
      const entry = await hub.want(slug, { branch, sha });
      if (current?.slug === slug && current.sha !== sha) current.controller.abort();
      if (entry.build !== 'waiting' || (current?.slug === slug && current.sha === sha)) waiting.delete(slug);
      else waiting.set(slug, { slug, branch, sha, repoPath });
      void pump();
    },
    close() {
      closing = true;
      current?.controller.abort();
    },
  };
}
