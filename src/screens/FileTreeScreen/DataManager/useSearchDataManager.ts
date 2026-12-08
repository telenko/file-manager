import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { NativeModules } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';

import { FileApi, type DirItem, type SearchFile } from '../../../services/FileApi';
import type { DataManagerHookType, DataManagerType } from './DataManagerType';
import type { AppDispatch, RootState } from '../../../store';

import {
  appendSearchFiles,
  resolveFilePaths,
  setSearchFiles,
} from '../../../store/fileDataSlice';
import { wrapDirItemsWithDates } from './wrapDirItemsWithDates';

const { SearchFilesModule } = NativeModules;
const EMPTY_PATHS: string[] = [];
const EMPTY_FILE_RECORD: Record<string, DirItem> = {};

const withSearchResultName = (item: DirItem, entity: SearchFile): DirItem => {
  if (item.name.trim()) {
    return item;
  }

  const fileName =
    entity.fileName.trim() || entity.filePath.split(/[\\/]/).pop() || '';
  return { ...item, name: fileName };
};

export const adaptEmbeddingItemIntoDirItem = (
  entity: SearchFile,
  fileRecord: Record<string, DirItem> = EMPTY_FILE_RECORD,
): DirItem | null => {
  const existingItem = fileRecord[entity.filePath];
  if (existingItem) {
    return withSearchResultName(existingItem, entity);
  }

  return null;
};

export const resolveSearchResultIntoDirItem = async (
  entity: SearchFile,
  fileRecord: Record<string, DirItem> = EMPTY_FILE_RECORD,
): Promise<DirItem | null> => {
  const cachedItem = adaptEmbeddingItemIntoDirItem(entity, fileRecord);
  if (cachedItem) {
    return cachedItem;
  }

  try {
    const item = await FileApi.getMetadata(entity.filePath);
    return withSearchResultName(item, entity);
  } catch (error) {
    console.error(
      `Failed to load metadata for search result: ${entity.filePath}`,
      error,
    );
    return null;
  }
};

export const useSearchDataManager: DataManagerHookType = ({
  searchQuery = '',
  isActive = true,
}): DataManagerType => {
  const { i18n } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();

  const paths = useSelector((state: RootState) =>
    isActive ? state.fileData.searchFiles : EMPTY_PATHS,
  );
  const fileRecord = useSelector(
    (state: RootState) =>
      (isActive && state.fileData.fileRecord) || EMPTY_FILE_RECORD,
  );

  const selectedMediaTypes = useSelector(
    (state: RootState) => state.fileTree.selectedMediaTypes || [],
  );
  const selectedMediaTypesKey = selectedMediaTypes.join(',');

  const fileRecordRef = useRef(fileRecord);
  fileRecordRef.current = fileRecord;
  const items = useMemo(
    () => resolveFilePaths(paths, fileRecord),
    [paths, fileRecord],
  );

  const language = i18n.resolvedLanguage ?? i18n.language;
  const layoutItems = useMemo(
    () => (isActive ? wrapDirItemsWithDates(items, language) : []),
    [items, language, isActive],
  );

  const itemsRef = useRef(items);
  itemsRef.current = items;

  const latestQueryRef = useRef(searchQuery.trim());
  latestQueryRef.current = searchQuery.trim();
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const selectedMediaTypesKeyRef = useRef(selectedMediaTypesKey);
  selectedMediaTypesKeyRef.current = selectedMediaTypesKey;
  const previousMediaTypesKeyRef = useRef(selectedMediaTypesKey);

  // Інвалідує результати старих запитів.
  const requestIdRef = useRef(0);
  const nextSearchOffsetRef = useRef(0);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [loadingDone, setLoadingDone] = useState(false);

  const updateItemsAndProvider = useCallback(
    (newItems: DirItem[], append = false) => {
      itemsRef.current = append ? [...itemsRef.current, ...newItems] : newItems;
      dispatch(append ? appendSearchFiles(newItems) : setSearchFiles(newItems));
    },
    [dispatch],
  );

  const loadPage = useCallback(
    async (offset = 0, size = 50): Promise<DirItem[]> => {
      const query = latestQueryRef.current;
      const mediaTypesKey = selectedMediaTypesKey;

      if (!isActiveRef.current) {
        return [];
      }

      // Без запиту нативний модуль не викликається.
      if (!query) {
        ++requestIdRef.current;
        setIsLoading(false);
        setLoadingDone(false);
        setError(null);
        return [];
      }

      if (selectedMediaTypes.length === 0) {
        ++requestIdRef.current;
        updateItemsAndProvider([]);
        setIsLoading(false);
        setLoadingDone(true);
        setError(null);
        return [];
      }

      const requestId = ++requestIdRef.current;

      setIsLoading(true);
      setError(null);

      try {
        const rawResults: SearchFile[] = await SearchFilesModule.searchFiles(
          query,
          { mediaTypes: selectedMediaTypes },
          null,
          offset,
          size,
        );

        // Ігноруємо результат, якщо запит уже не актуальний.
        if (
          !isActiveRef.current ||
          requestId !== requestIdRef.current ||
          latestQueryRef.current !== query ||
          selectedMediaTypesKeyRef.current !== mediaTypesKey
        ) {
          return [];
        }

        const formattedItems = (await Promise.all(
          (rawResults || []).map(entity =>
            resolveSearchResultIntoDirItem(entity, fileRecordRef.current),
          ),
        ))
          .filter((item): item is DirItem => item !== null);

        if (
          !isActiveRef.current ||
          requestId !== requestIdRef.current ||
          latestQueryRef.current !== query ||
          selectedMediaTypesKeyRef.current !== mediaTypesKey
        ) {
          return [];
        }

        updateItemsAndProvider(formattedItems, offset !== 0);

        nextSearchOffsetRef.current = offset + rawResults.length;
        setLoadingDone(rawResults.length < size);

        return formattedItems;
      } catch (err: unknown) {
        if (
          isActiveRef.current &&
          requestId === requestIdRef.current &&
          latestQueryRef.current === query &&
          selectedMediaTypesKeyRef.current === mediaTypesKey
        ) {
          const message =
            err instanceof Error
              ? err.message
              : 'Unknown search error occurred';

          setError(new Error(message));
        }

        return [];
      } finally {
        if (
          isActiveRef.current &&
          requestId === requestIdRef.current &&
          selectedMediaTypesKeyRef.current === mediaTypesKey
        ) {
          setIsLoading(false);
        }
      }
    },
    [updateItemsAndProvider, selectedMediaTypes],
  );

  useEffect(() => {
    const mediaTypesChanged =
      previousMediaTypesKeyRef.current !== selectedMediaTypesKey;
    previousMediaTypesKeyRef.current = selectedMediaTypesKey;

    if (!isActive) {
      ++requestIdRef.current;
      setIsLoading(false);
      return;
    }

    const query = searchQuery.trim();

    // Інвалідуємо попередній пошук відразу після зміни запиту.
    ++requestIdRef.current;
    nextSearchOffsetRef.current = 0;

    if (!query) {
      updateItemsAndProvider([]);
      setIsLoading(false);
      setLoadingDone(false);
      setError(null);
      return;
    }

    if (mediaTypesChanged && selectedMediaTypes.length > 0) {
      updateItemsAndProvider([]);
      void loadPage(0, 50);
      return;
    }

    if (selectedMediaTypes.length === 0) {
      void loadPage(0, 50);
      return;
    }

    setIsLoading(true);
    setLoadingDone(false);

    const timer = setTimeout(() => {
      // Не запускаємо пошук, якщо користувач уже ввів інший запит.
      if (latestQueryRef.current === query) {
        void loadPage(0, 50);
      }
    }, 400);

    return () => {
      clearTimeout(timer);
    };
  }, [
    isActive,
    searchQuery,
    selectedMediaTypesKey,
    selectedMediaTypes,
    loadPage,
    updateItemsAndProvider,
  ]);

  const loadPageRef = useRef(loadPage);
  loadPageRef.current = loadPage;

  const load = useCallback(() => {
    if (!isActiveRef.current || !latestQueryRef.current) {
      return Promise.resolve();
    }

    return loadPageRef.current(0, 50).then(() => {});
  }, []);

  const loadNext = useCallback(() => {
    if (
      !isActiveRef.current ||
      !latestQueryRef.current ||
      isLoading ||
      loadingDone
    ) {
      return Promise.resolve();
    }

    return loadPage(nextSearchOffsetRef.current, 500).then(() => {});
  }, [loadPage, isLoading, loadingDone]);

  return {
    isActive,
    load,
    loadNext,
    dirItems: items,
    layoutItems,
    isLoading,
    error,
    loadingDone,
    hasFiles: items.length > 0,
  };
};
