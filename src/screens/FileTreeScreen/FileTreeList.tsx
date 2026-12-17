import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import {
  DataProvider,
  LayoutProvider,
  RecyclerListView,
} from 'recyclerlistview';
import { RefreshControl } from 'react-native-gesture-handler';
import type { LayoutItem } from './DataManager/LayoutItem';
import { ScrollableRecyclerListView } from '../../common/components/ScrollIndicator';
import { ScrollIndicatorContextType } from '../../common/components/ScrollIndicator/ScrollIndicatorProvider';
import type { DirItem } from '../../services/FileApi';

export type FileTreeListRef = {
  updateSelection: (selectedPaths: string[]) => void;
  scrollToIndex: (index: number) => void;
};

type FileTreeListProps = {
  scrollKey: string;
  dataProvider: DataProvider;
  layoutProvider: LayoutProvider;
  rowRenderer: (type: string | number, item: LayoutItem) => React.ReactElement;
  listStyle?: ViewStyle;
  isRefreshing: boolean;
  isLoading?: boolean;
  onRefresh: () => void;
  timestamps: (number | undefined)[];
  scrollIndicator: ScrollIndicatorContextType;
  loadNext?: () => void;
  verifyVisibleFiles: (paths: string[]) => void;
};

const FileTreeList = forwardRef<FileTreeListRef, FileTreeListProps>(
  (
    {
      scrollKey,
      dataProvider,
      layoutProvider,
      rowRenderer,
      listStyle,
      isRefreshing,
      onRefresh,
      timestamps,
      scrollIndicator,
      loadNext,
      verifyVisibleFiles,
    },
    forwardedRef,
  ) => {
    const listRef = useRef<RecyclerListView<any, any>>(null);
    const extendedStateRef = useRef({ selectedPaths: [] as string[] });
    const visibleIndicesRef = useRef<number[]>([]);
    const verifyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const onLayoutWorkersRef = useRef<Array<() => void>>([]);
    const isLayoutReady = useRef(false);

    const flushLayoutWorkers = useCallback(() => {
      if (!isLayoutReady.current || onLayoutWorkersRef.current.length === 0) {
        return;
      }
      const workers = onLayoutWorkersRef.current.splice(0);
      requestAnimationFrame(() => {
        workers.forEach(worker => worker());
      });
    }, []);

    useEffect(() => {
      isLayoutReady.current = false;
      onLayoutWorkersRef.current = [];
    }, [scrollKey]);

    const verifyCurrentVisibleFiles = useCallback(() => {
      const visiblePaths = visibleIndicesRef.current
        .slice()
        .sort((first, second) => first - second)
        .map(index => dataProvider.getDataForIndex(index))
        .filter((item): item is DirItem => {
          return (
            typeof item === 'object' &&
            item !== null &&
            'path' in item &&
            'isFile' in item &&
            item.isFile === true
          );
        })
        .slice(0, 30)
        .map(item => item.path);

      if (visiblePaths.length > 0) {
        verifyVisibleFiles(visiblePaths);
      }
    }, [dataProvider, verifyVisibleFiles]);

    const scheduleVisibleFilesVerification = useCallback(() => {
      if (verifyTimerRef.current) {
        clearTimeout(verifyTimerRef.current);
      }
      verifyTimerRef.current = setTimeout(() => {
        verifyTimerRef.current = null;
        verifyCurrentVisibleFiles();
      }, 600);
    }, [verifyCurrentVisibleFiles]);

    const handleVisibleIndicesChanged = useCallback(
      (indices: number[]) => {
        if (!isLayoutReady.current && indices.length > 0) {
          isLayoutReady.current = true;
        }
        visibleIndicesRef.current = indices;
        scheduleVisibleFilesVerification();
        flushLayoutWorkers();
      },
      [scheduleVisibleFilesVerification, flushLayoutWorkers],
    );

    useEffect(() => {
      scheduleVisibleFilesVerification();
    }, [dataProvider, scrollKey, scheduleVisibleFilesVerification]);

    useEffect(
      () => () => {
        if (verifyTimerRef.current) {
          clearTimeout(verifyTimerRef.current);
        }
      },
      [],
    );

    useImperativeHandle(
      forwardedRef,
      () => ({
        updateSelection(selectedPaths: string[]) {
          extendedStateRef.current.selectedPaths = selectedPaths;
          listRef.current?.forceRerender();
        },
        scrollToIndex(index: number) {
          const scrollWorker = () => {
            listRef.current?.scrollToIndex(index, false);
          };

          if (!isLayoutReady.current) {
            onLayoutWorkersRef.current.push(scrollWorker);
            return;
          }

          scrollWorker();
        },
      }),
      [],
    );

    const refreshControl = useMemo(
      () => <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />,
      [isRefreshing, onRefresh],
    );

    return (
      <View
        style={styles.listContainer}
        onLayout={scheduleVisibleFilesVerification}>
        <ScrollableRecyclerListView
          ref={listRef}
          canChangeSize
          scrollKey={scrollKey}
          extendedState={extendedStateRef.current}
          dataProvider={dataProvider}
          layoutProvider={layoutProvider}
          rowRenderer={rowRenderer}
          style={listStyle}
          optimizeForInsertDeleteAnimations
          // @ts-ignore
          refreshControl={refreshControl}
          timestamps={timestamps}
          scrollIndicator={scrollIndicator}
          onVisibleIndicesChanged={handleVisibleIndicesChanged}
          onEndReached={loadNext}
          onEndReachedThreshold={0.5}
        />
      </View>
    );
  },
);

export default React.memo(FileTreeList);

const styles = StyleSheet.create({
  listContainer: {
    flex: 1,
    minHeight: 0,
  },
});