import { describe, expect, it } from 'vitest';
import {
    QualityGatesObserver,
    countFloatingRequirements,
    countForbiddenBypasses,
    parseCommandOutcome,
} from '../quality-gates';

describe('WPipe QualityGatesObserver', () => {
    /**
     * Validates detection of forbidden WPipe Rule 17 inline bypasses and
     * Rule 15 floating requirement specifiers.
     */
    it('detects forbidden bypass directives and unpinned requirements', () => {
        const py = [
            'def fn():',
            '    x = 1  # pylint: disable=unused-variable',
            '    y = 2  # type: ignore',
            '    z = 3  # noqa',
        ].join('\n');
        expect(countForbiddenBypasses(py)).toBe(3);

        const reqs = 'fastapi==0.115.0\nuvicorn>=0.30.0\npydantic~=2.8.0\n# comment\npytest\n';
        expect(countFloatingRequirements(reqs)).toBe(3);
    });

    /**
     * Validates passive command outcome parsing for pylint (>= 9.3), pytest coverage (> 80%),
     * pre-commit, and mypy.
     */
    it('parses pylint score, pytest coverage, and pre-commit outcomes', () => {
        const lintOk = parseCommandOutcome('pylint app/', 'Your code has been rated at 9.52/10', 0);
        expect(lintOk.kind).toBe('pylint');
        expect(lintOk.passed).toBe(true);
        expect(lintOk.pylintScore).toBe(9.52);

        const lintLow = parseCommandOutcome('pylint app/', 'Your code has been rated at 8.90/10', 0);
        expect(lintLow.passed).toBe(false);

        const covOk = parseCommandOutcome('pytest --cov=app', 'TOTAL 100 12 88%', 0);
        expect(covOk.kind).toBe('pytest');
        expect(covOk.passed).toBe(true);
        expect(covOk.coveragePct).toBe(88);

        const covLow = parseCommandOutcome('pytest --cov=app', 'TOTAL 100 30 70%', 0);
        expect(covLow.passed).toBe(false);

        expect(parseCommandOutcome('pre-commit run --all-files', '', 0).passed).toBe(true);
        expect(parseCommandOutcome('git commit -m "test"', '', 1).passed).toBe(false);
        expect(parseCommandOutcome('mypy app/', '', 0).kind).toBe('mypy');
    });

    /**
     * Validates clean-refactor transitions (<= 200 lines) and suppression removal
     * tracking in QualityGatesObserver.getStatus().
     */
    it('tracks clean refactors, suppression removal, and fullGreen state', () => {
        const observer = new QualityGatesObserver();
        const bigPy = Array.from({ length: 210 }, (_, i) => `x_${i} = ${i}  # noqa`).join('\n');
        const first = observer.evaluateSavedFile('/repo/app/service.py', bigPy);
        expect(first.compliant).toBe(false);
        expect(first.cleanRefactorAchieved).toBe(false);
        expect(observer.getStatus().fullGreen).toBe(false);

        const cleanPy = Array.from({ length: 120 }, (_, i) => `x_${i} = ${i}`).join('\n');
        const second = observer.evaluateSavedFile('/repo/app/service.py', cleanPy);
        expect(second.compliant).toBe(true);
        expect(second.cleanRefactorAchieved).toBe(true);
        expect(second.suppressionsRemoved).toBe(210);
        expect(observer.getStatus().fullGreen).toBe(true);
    });
});
