/** Run independent jobs a few at a time, each worker with a browser of its own. Firefox pages in one browser share focus. */
export async function workers(jobs, launch, { size = 4 } = {}) {
  const queue = [...jobs], failures = [];
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => {
    const browser = await launch();
    try {
      for (let job = queue.shift(); job; job = queue.shift()) {
        try { await job.run(browser); }
        catch (error) { failures.push(Object.assign(error, { job: job.name })); }
      }
    } finally { await browser.close(); }
  }));
  if (failures.length) throw new AggregateError(failures, failures.map(error => `${error.job}: ${error.stack}`).join('\n\n'));
}
