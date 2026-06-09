export interface EligibilityContext {
    targetMemberIds: Set<string>;
    processedIds: string[];
    excludedNumbers: Set<string>;
}

export function filterEligible(ids: string[], { targetMemberIds, processedIds, excludedNumbers }: EligibilityContext): string[] {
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

export function buildBatch(selfIds: string[], readIds: string[], maxBatchSize: number): string[] {
    const out: string[] = [];
    let selfIdx = 0;
    let readIdx = 0;
    while (out.length < maxBatchSize && (selfIdx < selfIds.length || readIdx < readIds.length)) {
        if (readIdx < readIds.length && out.length < maxBatchSize) out.push(readIds[readIdx++]);
        if (selfIdx < selfIds.length && out.length < maxBatchSize) out.push(selfIds[selfIdx++]);
    }
    return out;
}

module.exports = { filterEligible, buildBatch };
