import { getTimestampAtOffset } from './scrollIndicatorUtils';

describe('getTimestampAtOffset', () => {
  it('uses item layout positions instead of evenly spaced item indexes', () => {
    const firstDate = 100;
    const secondDate = 200;
    const timestamps = [firstDate, firstDate, secondDate, secondDate];
    const layoutYs = [0, 40, 220, 260];

    expect(
      getTimestampAtOffset(timestamps, index => layoutYs[index], 180),
    ).toBe(firstDate);
    expect(
      getTimestampAtOffset(timestamps, index => layoutYs[index], 220),
    ).toBe(secondDate);
  });

  it('returns no timestamp when the list has no dated items', () => {
    expect(
      getTimestampAtOffset([undefined, undefined], () => 0, 0),
    ).toBeUndefined();
  });
});
