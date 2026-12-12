import { describe, expect, it } from 'vitest';
import { normalizeBranchDepartment } from '../shared/belikaDomain.ts';

describe('normalizeBranchDepartment', () => {
  it.each([
    ['Men', 'Men'],
    ['Women', 'Women'],
    ['Kids', 'Kids'],
    [' men ', 'Men'],
    ['WOMEN', 'Women'],
    [' all ', ''],
    ['', ''],
    [null, ''],
    [undefined, ''],
    [42, ''],
    ['Uncertain', ''],
  ])('normalizes %s to %s', (input, expected) => {
    expect(normalizeBranchDepartment(input)).toBe(expected);
  });
});