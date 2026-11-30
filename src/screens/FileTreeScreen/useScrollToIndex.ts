import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { isGroupHeaderItem } from './DataManager/LayoutItem';
import type { FileTreeListRef } from './FileTreeList';
import { DataManagerType } from './DataManager/DataManagerType';
import { useSearchQuery } from './SearchQueryContext';
import { FileManagerPath } from '../../common/types/navigation';

type UseScrollToIndexParams = {
  route: FileManagerPath;
  listRef: RefObject<FileTreeListRef | null>;
  layoutItemsRef: RefObject<DataManagerType['layoutItems']>;
  scrollTo?: string;
};

export const useScrollToIndexEffect = ({
  scrollTo,
  route,
  listRef,
  layoutItemsRef,
}: UseScrollToIndexParams) => {
  const targetScrollPath = scrollTo;
  const { searchQuery } = useSearchQuery();
  const isIndex = route.source === 'search' && !searchQuery?.trim();

  const [hasScrolledToTarget, setHasScrolledToTarget] = useState<boolean>(
    !targetScrollPath,
  );
  const scrolledFileRef = useRef<string | undefined>(targetScrollPath);

  useEffect(() => {
    setHasScrolledToTarget(!targetScrollPath);
    scrolledFileRef.current = targetScrollPath;
  }, [targetScrollPath]);

  const handleLoadComplete = useCallback(() => {
    if (!targetScrollPath) {
      setHasScrolledToTarget(true);
      return;
    }

    if (isIndex && !searchQuery && scrolledFileRef.current) {
      const index = layoutItemsRef.current.findIndex(
        item => !isGroupHeaderItem(item) && item.path === targetScrollPath,
      );
      if (index >= 0) {
        requestAnimationFrame(async () => {
          await new Promise<void>(r => setTimeout(r, 100)); // Додаємо невелику затримку перед скролом
          listRef.current?.scrollToIndex(index);
          setHasScrolledToTarget(true);
          scrolledFileRef.current = undefined;
        });
        return;
      }
    }
  }, [route, route.source, searchQuery, isIndex, targetScrollPath]);

  return { hasScrolledToTarget, handleLoadComplete };

};
