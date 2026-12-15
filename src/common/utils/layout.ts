import { useWindowDimensions } from "react-native";
import { useTheme } from "../../theme";
import { useMemo } from "react";

const calcGridColumns = (windowWidth: number, gridWidthBase: number) => {
  return Math.round(windowWidth / gridWidthBase);
};

type GridColumns = {
  TILE_BASE: number;
  TILE_HEIGHT: number;
  TILE_DESCRIPTION_HEIGHT: number;
  TILE_GAP: number;
  COLUMNS_COUNT: number;
};

const GRID_GAP_SINGLE = 1.5;
const GRID_DESCRIPTION_HEIGHT = 24;

export const useGridColumns = () => {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const SCREEN_WIDTH_NO_PADDING = width - 2;
  const columns = useMemo(() => calcGridColumns(SCREEN_WIDTH_NO_PADDING, theme.layout.GRID_WIDTH_BASE), [SCREEN_WIDTH_NO_PADDING, theme.layout.GRID_WIDTH_BASE]);

  const GRID_WIDTH =
    SCREEN_WIDTH_NO_PADDING / columns;

  const GRID_HEIGHT = GRID_WIDTH + GRID_DESCRIPTION_HEIGHT;

  return {
    TILE_BASE: GRID_WIDTH,
    TILE_HEIGHT: GRID_HEIGHT,
    TILE_DESCRIPTION_HEIGHT: GRID_DESCRIPTION_HEIGHT,
    TILE_GAP: GRID_GAP_SINGLE,
    COLUMNS_COUNT: columns,
  } as GridColumns;
};