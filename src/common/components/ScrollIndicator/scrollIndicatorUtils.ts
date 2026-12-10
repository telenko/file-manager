export const getTimestampAtOffset = (
  timestamps: (number | undefined)[],
  getLayoutY: (index: number) => number | undefined,
  offset: number,
): number | undefined => {
  let low = 0;
  let high = timestamps.length - 1;
  let index = 0;

  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const layoutY = getLayoutY(middle);
    if (layoutY === undefined || layoutY > offset) {
      high = middle - 1;
    } else {
      index = middle;
      low = middle + 1;
    }
  }

  for (let i = index; i < timestamps.length; i++) {
    if (timestamps[i] !== undefined) {
      return timestamps[i];
    }
  }
  for (let i = index - 1; i >= 0; i--) {
    if (timestamps[i] !== undefined) {
      return timestamps[i];
    }
  }
  return undefined;
};
