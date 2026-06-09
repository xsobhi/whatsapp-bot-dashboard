// Filter candidate JIDs down to those eligible for migration: correct
// region prefix, not already in target, not previously processed, not in
// the exclusion list.
function filterEligible(ids, { targetMemberIds, processedIds, excludedNumbers }) {
    const processedSet = new Set(processedIds);
    return ids.filter((id) => {
        const num = id.replace("@c.us", "");
        const inRegion = num.startsWith("970") || num.startsWith("972");
        return inRegion
            && !processedSet.has(id)
            && !targetMemberIds.has(id)
            && !excludedNumbers.has(num);
    });
}

// Build a batch up to `maxBatchSize` taking one from each list in turn so
// that the load is split evenly (50/50) between adding-bot sources and
// reading-bot sources.
function buildBatch(selfIds, readIds, maxBatchSize) {
    const out = [];
    let selfIdx = 0;
    let readIdx = 0;
    while (out.length < maxBatchSize && (selfIdx < selfIds.length || readIdx < readIds.length)) {
        if (readIdx < readIds.length && out.length < maxBatchSize) out.push(readIds[readIdx++]);
        if (selfIdx < selfIds.length && out.length < maxBatchSize) out.push(selfIds[selfIdx++]);
    }
    return out;
}

module.exports = { filterEligible, buildBatch };
