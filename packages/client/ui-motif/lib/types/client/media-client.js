export function mediaClient(brand, request = fetch) {
    const url = (operation, extra = {}) => '/motif-media/' + operation + '?' + new URLSearchParams({ brand, ...extra }).toString();
    async function json(operation, method, value, signal) {
        const response = await request(url(operation), { method, credentials: 'same-origin', ...(signal ? { signal } : {}),
            ...(value === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) }) });
        if (!response.ok)
            throw new Error('Media operation unavailable or refused. Refresh status before retrying.');
        return await response.json();
    }
    return {
        readiness: (signal) => json('readiness', 'GET', undefined, signal),
        async import(file, signal) {
            const response = await request(url('import', { name: file.name }), { method: 'POST', body: file, credentials: 'same-origin', signal });
            if (!response.ok)
                throw new Error('Media import failed or unavailable.');
            return await response.json();
        },
        proposal: (sourceId, instruction, signal) => json('proposal', 'POST', { sourceId, instruction }, signal),
        async readProposal(proposal, signal) {
            const response = await request(url('proposal', { proposal }), { credentials: 'same-origin', signal });
            if (!response.ok)
                throw new Error('Proposal unavailable or invalid. Check the Brand Session.');
            return await response.json();
        },
        review: (sourceId, clips, signal) => json('review', 'POST', { sourceId, clips }, signal),
        start: (revision, signal) => json('start', 'POST', { revision }, signal),
        async status(job, signal) {
            const response = await request(url('status', { job }), { credentials: 'same-origin', signal });
            if (!response.ok)
                throw new Error('Media status unavailable.');
            return await response.json();
        },
        async cancel(job, signal) {
            const response = await request(url('cancel', { job }), { method: 'POST', credentials: 'same-origin', signal });
            if (!response.ok)
                throw new Error('Cancellation not confirmed. Check status before leaving.');
        },
        history: (signal) => json('history', 'GET', undefined, signal),
        output: (job) => url('output', { job }),
    };
}
//# sourceMappingURL=media-client.js.map