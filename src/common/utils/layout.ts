export const calcGridColumns = (windowWidth: number, gridWidthBase: number) => {
  return Math.round(windowWidth / gridWidthBase);
};