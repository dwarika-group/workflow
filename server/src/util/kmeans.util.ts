interface KMeansResult {
    centroids: number[];
    counts: number[];
    assignments: number[];
}

const runKMeans = (data: number[], k: number, maxIterations: number): KMeansResult | null => {
    if (data.length < k) return null;

    const sorted = [...data].sort((a, b) => a - b);
    const centroids = Array.from({ length: k }, (_, i) => sorted[Math.floor(((i + 0.5) * sorted.length) / k)]!);

    const assignments = new Array<number>(data.length).fill(-1);
    let converged = false;
    let iterations = 0;

    while (!converged && iterations < maxIterations) {
        converged = true;

        for (let i = 0; i < data.length; i++) {
            let minDistance = Infinity;
            let closest = -1;
            for (let j = 0; j < k; j++) {
                const distance = Math.abs(data[i]! - centroids[j]!);
                if (distance < minDistance) {
                    minDistance = distance;
                    closest = j;
                }
            }
            if (assignments[i] !== closest) {
                assignments[i] = closest;
                converged = false;
            }
        }

        if (!converged) {
            const sums = new Array<number>(k).fill(0);
            const counts = new Array<number>(k).fill(0);
            for (let i = 0; i < data.length; i++) {
                const cluster = assignments[i]!;
                sums[cluster] = sums[cluster]! + data[i]!;
                counts[cluster] = counts[cluster]! + 1;
            }
            for (let j = 0; j < k; j++) {
                if (counts[j]! > 0) centroids[j] = sums[j]! / counts[j]!;
            }
        }
        iterations++;
    }

    const counts = new Array<number>(k).fill(0);
    for (const cluster of assignments) counts[cluster]! += 1;

    const order = centroids.map((_, i) => i).sort((a, b) => centroids[a]! - centroids[b]!);
    const rank = new Array<number>(k);
    order.forEach((originalIndex, sortedRank) => {
        rank[originalIndex] = sortedRank;
    });

    return {
        centroids: order.map((i) => centroids[i]!),
        counts: order.map((i) => counts[i]!),
        assignments: assignments.map((originalIndex) => rank[originalIndex]!),
    };
};

export function dominantClusterCenter(data: number[], k: number, maxIterations = 100): number | null {
    const result = runKMeans(data, k, maxIterations);
    if (!result) return null;

    let bestIndex = 0;
    for (let i = 1; i < result.counts.length; i++) {
        if (result.counts[i]! > result.counts[bestIndex]!) bestIndex = i;
    }
    return result.centroids[bestIndex]!;
}
