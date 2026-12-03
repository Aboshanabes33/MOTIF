/** Retains admitted copies until commit, pausing automatic retries after failure. */
export class LiveWriteBuffer {
    options;
    events = [];
    timer;
    draining;
    paused = false;
    report;
    constructor(options) {
        this.options = options;
    }
    /** Number of admitted events awaiting commit. */
    get length() { return this.events.length; }
    /** Whether a durability drain is in progress. */
    get active() { return this.draining !== undefined; }
    /**
     * Admit exclusively owned event copies and schedule their durability deadline.
     * @param events - backend-validated or snapshotted live events.
     * @param report - observes automatic write failures.
     */
    append(events, report) {
        this.events.push(...events);
        this.report = report;
        if (this.paused || !this.options.canSchedule())
            return;
        if (this.events.length >= this.options.maxEvents) {
            void this.drain().catch(report);
        }
        else if (this.timer === undefined) {
            this.timer = setTimeout(() => {
                this.timer = undefined;
                void this.drain().catch(report);
            }, this.options.delayMs);
        }
    }
    /**
     * Commit all admitted events in order; concurrent callers join one drain.
     * @returns durability completion, rejecting with the backend's write failure.
     */
    drain() {
        if (this.draining !== undefined)
            return this.draining;
        this.cancelTimer();
        this.paused = false;
        return this.draining = this.commit().finally(() => {
            this.draining = undefined;
            if (this.events.length > 0 && !this.paused && this.options.canSchedule() && this.report !== undefined) {
                void this.drain().catch(this.report);
            }
        });
    }
    cancelTimer() {
        if (this.timer !== undefined) {
            clearTimeout(this.timer);
            this.timer = undefined;
        }
    }
    async commit() {
        while (this.events.length > 0) {
            try {
                await this.options.enqueue(async () => {
                    this.cancelTimer();
                    const batch = this.events.splice(0, this.options.maxEvents);
                    try {
                        await this.options.persist(batch);
                    }
                    catch (error) {
                        if (this.options.retry(error))
                            this.events = batch.concat(this.events);
                        this.paused = true;
                        throw error;
                    }
                });
            }
            catch (error) {
                this.paused = true;
                throw error;
            }
        }
    }
}
//# sourceMappingURL=buffer.js.map