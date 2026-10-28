export interface RowStage {
    built: number;
    complete: boolean;
}

export type RowStageListener = (stage: RowStage) => void;

export interface BuildEnvironment {
    now: () => number;
    requestFrame: (callback: () => void) => void;
    flush: (work: () => void) => void;
    frameBudgetMs: number;
}

interface Participant {
    listener: RowStageListener;
    getTotal: () => number;
}

interface RowState {
    seq: number;
    built: number;
    complete: boolean;
    participants: Set<Participant>;
}

export const BUILD_FRAME_BUDGET_MS = 6;
export const EMPTY_STAGE: RowStage = { built: 0, complete: false };
export const COMPLETE_STAGE: RowStage = { built: 0, complete: true };
export const START_UNIT = 0;

export const stepUnit = (stepIndex: number) => stepIndex + 1;
export const rowUnitCount = (stepCount: number) => stepCount + 1;
export const isUnitBuilt = (stage: RowStage, unit: number) => stage.complete || stage.built > unit;
export const isSameStage = (a: RowStage, b: RowStage) => a.built === b.built && a.complete === b.complete;

function resolveTotal(row: RowState): number {
    let total = 1;
    for (const { getTotal } of row.participants) total = Math.max(total, getTotal());
    return total;
}

export function createBuildScheduler(env: BuildEnvironment) {
    const rows = new Map<string, RowState>();
    let nextSeq = 0;
    let scheduled = false;

    function pickNext(): RowState | undefined {
        let best: RowState | undefined;
        for (const row of rows.values()) {
            if (row.complete) continue;
            if (!best || row.built < best.built || (row.built === best.built && row.seq < best.seq)) best = row;
        }
        return best;
    }

    function publish(row: RowState) {
        const stage: RowStage = { built: row.built, complete: row.complete };
        row.participants.forEach(({ listener }) => listener(stage));
    }

    function build(row: RowState) {
        row.built += 1;
        if (row.built >= resolveTotal(row)) row.complete = true;
        publish(row);
    }

    function schedule() {
        if (scheduled) return;
        scheduled = true;
        env.requestFrame(frame);
    }

    function frame() {
        scheduled = false;
        const startedAt = env.now();
        let next = pickNext();
        while (next) {
            const row = next;
            env.flush(() => build(row));
            if (env.now() - startedAt >= env.frameBudgetMs) break;
            next = pickNext();
        }
        if (pickNext()) schedule();
    }

    function register(key: string, getTotal: () => number, listener: RowStageListener): () => void {
        let row = rows.get(key);
        if (!row) {
            row = { seq: nextSeq++, built: 0, complete: false, participants: new Set() };
            rows.set(key, row);
        }
        const owner = row;
        const participant: Participant = { listener, getTotal };
        owner.participants.add(participant);
        listener({ built: owner.built, complete: owner.complete });
        if (!owner.complete) schedule();
        return () => {
            owner.participants.delete(participant);
            if (owner.participants.size === 0 && rows.get(key) === owner) rows.delete(key);
        };
    }

    return { register };
}
