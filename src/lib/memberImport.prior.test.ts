import { describe, expect, it } from 'bun:test';
import { buildImportRows, guessColumns } from './memberImport';

describe('PunchPass lifetime class count', () => {
  it('reads "Total Visits" as classes attended, not classes remaining', () => {
    const columns = guessColumns(['Email', 'Pass', 'Remaining', 'Total Visits']);
    expect(columns.prior_classes).toBe(3);
    expect(columns.credits).toBe(2);
    const [row] = buildImportRows([['a@b.co', '10 Class Pack', '4', '98']], columns, () => 'pack', '2026-12-10');
    expect(row.prior_classes).toBe(98);
    expect(row.credits).toBe(4);
  });
});
