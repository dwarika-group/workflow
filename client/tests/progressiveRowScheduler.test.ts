import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
    COMPLETE_STAGE,
    EMPTY_STAGE,
    START_UNIT,
    createBuildScheduler,
    isUnitBuilt,
    rowUnitCount,
    stepUnit,
} from 'features/chainlists/timeline/series/ProgressiveRow.model';
import type { RowStage } from 'features/chainlists/timeline/series/ProgressiveRow.model';
import { RowGate } from 'features/chainlists/timeline/series/RowGate';
import { RowStageContext } from 'features/chainlists/timeline/series/RowGate.viewmodel';

function createHarness({ unitCost = 0, budget = 6 }: { unitCost?: number; budget?: number } = {}) {
    let time = 0;
    let flushes = 0;
    const frames: (() => void)[] = [];
    const scheduler = createBuildScheduler({
        now: () => time,
        requestFrame: (callback) => {
            frames.push(callback);
        },
        flush: (work) => {
            flushes += 1;
            work();
            time += unitCost;
        },
        frameBudgetMs: budget,
    });
    return {
        scheduler,
        runFrame: () => frames.splice(0).forEach((callback) => callback()),
        pendingFrames: () => frames.length,
        flushCount: () => flushes,
    };
}

const total = (value: number) => () => value;

function listen() {
    const stages: RowStage[] = [];
    return {
        stages,
        listener: (stage: RowStage) => {
            stages.push(stage);
        },
        last: () => stages[stages.length - 1]!,
    };
}

function trace(events: string[], name: string) {
    return (stage: RowStage) => {
        events.push(`${name}:${stage.built}`);
    };
}

describe('progressive row scheduler', () => {
    it('builds a row one unit per frame when a unit overruns the budget, and completes it after the last', () => {
        const { scheduler, runFrame } = createHarness({ unitCost: 10 });
        const row = listen();
        scheduler.register('r1', total(3), row.listener);
        expect(row.stages).toEqual([EMPTY_STAGE]);

        runFrame();
        expect(row.last()).toEqual({ built: 1, complete: false });
        runFrame();
        expect(row.last()).toEqual({ built: 2, complete: false });
        runFrame();
        expect(row.last()).toEqual({ built: 3, complete: true });
    });

    it('builds several units in one frame while they fit in the budget', () => {
        const { scheduler, runFrame } = createHarness({ unitCost: 2, budget: 6 });
        const row = listen();
        scheduler.register('r1', total(5), row.listener);

        runFrame();
        expect(row.last()).toEqual({ built: 3, complete: false });
        runFrame();
        expect(row.last()).toEqual({ built: 5, complete: true });
    });

    it('always builds at least one unit per frame, even when a unit overruns the budget', () => {
        const { scheduler, runFrame, flushCount } = createHarness({ unitCost: 100 });
        scheduler.register('r1', total(4), listen().listener);

        runFrame();
        expect(flushCount()).toBe(1);
        runFrame();
        expect(flushCount()).toBe(2);
    });

    it('renders every unit in its own flush', () => {
        const { scheduler, runFrame, flushCount } = createHarness({ unitCost: 1, budget: 100 });
        scheduler.register('r1', total(4), listen().listener);

        runFrame();
        expect(flushCount()).toBe(4);
    });

    it('gives every waiting row a unit before any row gets its next one', () => {
        const { scheduler, runFrame } = createHarness({ unitCost: 10 });
        const events: string[] = [];
        scheduler.register('a', total(3), trace(events, 'a'));
        scheduler.register('b', total(3), trace(events, 'b'));
        scheduler.register('c', total(3), trace(events, 'c'));
        events.length = 0;

        for (let i = 0; i < 9; i++) runFrame();
        expect(events).toEqual(['a:1', 'b:1', 'c:1', 'a:2', 'b:2', 'c:2', 'a:3', 'b:3', 'c:3']);
    });

    it('serves rows in the order they arrived, whatever their position in the list', () => {
        const { scheduler, runFrame } = createHarness({ unitCost: 10 });
        const events: string[] = [];
        scheduler.register('row9', total(1), trace(events, 'row9'));
        scheduler.register('row3', total(1), trace(events, 'row3'));
        scheduler.register('row5', total(1), trace(events, 'row5'));
        events.length = 0;

        for (let i = 0; i < 3; i++) runFrame();
        expect(events).toEqual(['row9:1', 'row3:1', 'row5:1']);
    });

    it('lets a row that arrives later get its first units before older rows get their next', () => {
        const { scheduler, runFrame } = createHarness({ unitCost: 10 });
        const events: string[] = [];
        scheduler.register('old', total(3), trace(events, 'old'));
        runFrame();
        runFrame();
        scheduler.register('new', total(3), trace(events, 'new'));
        events.length = 0;

        for (let i = 0; i < 4; i++) runFrame();
        expect(events).toEqual(['new:1', 'new:2', 'old:3', 'new:3']);
    });

    it('builds both halves of a row together, notifying them in the same unit', () => {
        const { scheduler, runFrame } = createHarness({ unitCost: 10 });
        const events: string[] = [];
        scheduler.register('r1', total(3), trace(events, 'start'));
        scheduler.register('r1', total(3), trace(events, 'steps'));
        events.length = 0;

        runFrame();
        expect(events).toEqual(['start:1', 'steps:1']);
        runFrame();
        expect(events).toEqual(['start:1', 'steps:1', 'start:2', 'steps:2']);
    });

    it('gives a half that joins mid-build the current stage straight away', () => {
        const { scheduler, runFrame } = createHarness({ unitCost: 10 });
        scheduler.register('r1', total(3), listen().listener);
        runFrame();
        runFrame();

        const late = listen();
        scheduler.register('r1', total(3), late.listener);
        expect(late.stages).toEqual([{ built: 2, complete: false }]);
    });

    it('shows a half that joins after its row was completed straight away', () => {
        const { scheduler, runFrame, pendingFrames } = createHarness({ unitCost: 10 });
        scheduler.register('r1', total(1), listen().listener);
        runFrame();

        const late = listen();
        scheduler.register('r1', total(1), late.listener);
        expect(late.last().complete).toBe(true);
        expect(pendingFrames()).toBe(0);
    });

    it('forgets a row once every half has unmounted, so it is built again from the back of the line', () => {
        const { scheduler, runFrame } = createHarness({ unitCost: 10 });
        const events: string[] = [];
        const offA = scheduler.register('a', total(2), trace(events, 'a'));
        scheduler.register('b', total(2), trace(events, 'b'));
        runFrame();
        offA();
        scheduler.register('a', total(2), trace(events, 'a-again'));
        events.length = 0;

        runFrame();
        runFrame();
        expect(events).toEqual(['b:1', 'a-again:1']);
    });

    it('drops a pending row that unmounted before its turn', () => {
        const { scheduler, runFrame, flushCount } = createHarness({ unitCost: 10 });
        const off = scheduler.register('r1', total(2), listen().listener);
        const other = listen();
        scheduler.register('r2', total(1), other.listener);
        off();

        runFrame();
        expect(other.last().complete).toBe(true);
        expect(flushCount()).toBe(1);
    });

    it('does nothing when every pending row unmounted before the frame ran', () => {
        const { scheduler, runFrame, flushCount, pendingFrames } = createHarness();
        const off = scheduler.register('r1', total(2), listen().listener);
        off();

        runFrame();
        expect(flushCount()).toBe(0);
        expect(pendingFrames()).toBe(0);
    });

    it('keeps building a row while at least one of its halves is mounted', () => {
        const { scheduler, runFrame } = createHarness({ unitCost: 10 });
        const offA = scheduler.register('r1', total(3), listen().listener);
        const b = listen();
        scheduler.register('r1', total(3), b.listener);
        offA();

        runFrame();
        expect(b.last()).toEqual({ built: 1, complete: false });
    });

    it('does not let a stale unmount remove a newer registration of the same row', () => {
        const { scheduler, runFrame } = createHarness({ unitCost: 10 });
        const staleOff = scheduler.register('r1', total(2), listen().listener);
        staleOff();
        const fresh = listen();
        scheduler.register('r1', total(2), fresh.listener);
        staleOff();
        const joined = listen();
        scheduler.register('r1', total(2), joined.listener);

        runFrame();
        expect(fresh.last()).toEqual({ built: 1, complete: false });
        expect(joined.last()).toEqual(fresh.last());
    });

    it('stops asking for frames when nothing is pending and starts again for new rows', () => {
        const { scheduler, runFrame, pendingFrames } = createHarness({ unitCost: 10 });
        scheduler.register('r1', total(1), listen().listener);
        expect(pendingFrames()).toBe(1);
        runFrame();
        expect(pendingFrames()).toBe(0);

        scheduler.register('r2', total(1), listen().listener);
        expect(pendingFrames()).toBe(1);
    });

    it('follows a row whose step count changes while it is being built', () => {
        const { scheduler, runFrame } = createHarness({ unitCost: 10 });
        const live = { total: 2 };
        const row = listen();
        scheduler.register('r1', () => live.total, row.listener);
        runFrame();

        live.total = 4;
        runFrame();
        runFrame();
        expect(row.last()).toEqual({ built: 3, complete: false });
        runFrame();
        expect(row.last()).toEqual({ built: 4, complete: true });
    });

    it('completes a row whose step count shrinks below what is already built', () => {
        const { scheduler, runFrame } = createHarness({ unitCost: 10 });
        const live = { total: 5 };
        const row = listen();
        scheduler.register('r1', () => live.total, row.listener);
        runFrame();
        runFrame();

        live.total = 1;
        runFrame();
        expect(row.last().complete).toBe(true);
    });

    it('leaves a completed row alone when its step count grows afterwards', () => {
        const { scheduler, runFrame, flushCount, pendingFrames } = createHarness({ unitCost: 10 });
        const live = { total: 1 };
        const row = listen();
        scheduler.register('r1', () => live.total, row.listener);
        runFrame();
        const flushed = flushCount();
        const notified = row.stages.length;

        live.total = 9;
        runFrame();
        expect(flushCount()).toBe(flushed);
        expect(row.stages).toHaveLength(notified);
        expect(pendingFrames()).toBe(0);
    });
});

describe('row units', () => {
    it('numbers the start card first and the step cards after it', () => {
        expect(START_UNIT).toBe(0);
        expect(stepUnit(0)).toBe(1);
        expect(stepUnit(4)).toBe(5);
        expect(rowUnitCount(0)).toBe(1);
        expect(rowUnitCount(6)).toBe(7);
    });

    it('counts a unit as built once the row passed it, or once the row is complete', () => {
        expect(isUnitBuilt(EMPTY_STAGE, START_UNIT)).toBe(false);
        expect(isUnitBuilt({ built: 1, complete: false }, 0)).toBe(true);
        expect(isUnitBuilt({ built: 1, complete: false }, 1)).toBe(false);
        expect(isUnitBuilt(COMPLETE_STAGE, 99)).toBe(true);
    });
});

describe('RowGate', () => {
    const render = (unit: number, stage?: RowStage, fallback?: string) => {
        const gate = createElement(RowGate, { unit, fallback, children: 'content' });
        return renderToStaticMarkup(stage ? createElement(RowStageContext.Provider, { value: stage }, gate) : gate);
    };

    it('renders its content when it is not inside a row being built', () => {
        expect(render(3)).toBe('content');
    });

    it('holds back a unit the row has not built yet, showing the fallback in its place', () => {
        expect(render(0, EMPTY_STAGE)).toBe('');
        expect(render(0, EMPTY_STAGE, 'empty cell')).toBe('empty cell');
        expect(render(1, { built: 1, complete: false }, 'empty cell')).toBe('empty cell');
    });

    it('renders a unit once the row has built it', () => {
        expect(render(0, { built: 1, complete: false }, 'empty cell')).toBe('content');
        expect(render(2, { built: 3, complete: false })).toBe('content');
    });

    it('renders every unit once the row is complete', () => {
        expect(render(8, COMPLETE_STAGE, 'empty cell')).toBe('content');
    });
});
