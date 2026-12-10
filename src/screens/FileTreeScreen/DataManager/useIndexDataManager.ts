import { useCallback, useEffect, useMemo, useRef } from 'react';
import { NativeModules } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { DirItem, IndexedFile } from '../../../services/FileApi';
import type { DataManagerHookType, DataManagerType } from './DataManagerType';
import { AppDispatch, RootState } from '../../../store';
import { useDispatch, useSelector } from 'react-redux';
import {
  appendIndexFiles,
  resolveFilePaths,
  setIndexFiles,
  setIndexMediaTypesKey,
  setIndexReady,
} from '../../../store/fileDataSlice';
import { usePagedLoader } from './usePagedLoader';
import { wrapDirItemsWithDates } from './wrapDirItemsWithDates';

const { FileIndexer } = NativeModules;
const EMPTY_PATHS: string[] = [];
const EMPTY_FILE_RECORD: Record<string, DirItem> = {};

/**
 * Адаптер для перетворення IndexedFile у DirItem.
 */
export const adaptIndexedItemIntoDirItem = (
  indexedFile: IndexedFile,
): DirItem => {
  const hasFileExtensionRegex = /\/[^\/]+\.[a-zA-Z0-9]+$/;
  const isFileCheck = hasFileExtensionRegex.test(indexedFile.filePath);

  return {
    ctimeMs: undefined,
    mtimeMs: indexedFile.lastModified,
    name: indexedFile.filePath.split('/').pop() ?? '',
    path: indexedFile.filePath,
    size: indexedFile.fileSize,
    isFile: isFileCheck,
    isDirectory: !isFileCheck,
  };
};

export const useIndexDataManager: DataManagerHookType = ({
  isActive = true,
  onComplete,
}): DataManagerType => {
  const { i18n } = useTranslation();
  const paths = useSelector((state: RootState) =>
    isActive ? state.fileData.indexFiles : EMPTY_PATHS,
  );
  const fileRecord = useSelector(
    (state: RootState) =>
      (isActive && state.fileData.fileRecord) || EMPTY_FILE_RECORD,
  );
  const indexMediaTypesKey = useSelector(
    (state: RootState) => state.fileData.indexMediaTypesKey,
  );
  const indexRevision = useSelector(
    (state: RootState) => state.fileData.indexRevision,
  );
  const previousIndexRevisionRef = useRef(indexRevision);
  const indexMediaTypesKeyRef = useRef(indexMediaTypesKey);
  indexMediaTypesKeyRef.current = indexMediaTypesKey;
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);
  const selectedMediaTypes = useSelector((state: RootState) => state.fileTree.selectedMediaTypes || []);
  const isIndexReady = useSelector((state: RootState) => state.fileData.indexReady || false);
  const items = useMemo(
    () => resolveFilePaths(paths, fileRecord),
    [paths, fileRecord],
  );
  const language = i18n.resolvedLanguage ?? i18n.language;
  const layoutItems = useMemo(
    () => (isActive ? wrapDirItemsWithDates(items, language) : []),
    [items, language, isActive],
  );
  const dispatch = useDispatch<AppDispatch>();
  const selectedMediaTypesKey = selectedMediaTypes.join(',');
  const selectedMediaTypesKeyRef = useRef(selectedMediaTypesKey);
  selectedMediaTypesKeyRef.current = selectedMediaTypesKey;
  const previousMediaTypesKeyRef = useRef(selectedMediaTypesKey);

  const setItems = useCallback(
    (newItems: DirItem[], append: boolean) => {
      dispatch(append ? appendIndexFiles(newItems) : setIndexFiles(newItems));
    },
    [dispatch],
  );

  const fetcher = useCallback(async (offset: number, limit: number) => {
    if (selectedMediaTypes.length === 0) {
      return [];
    }

    return await FileIndexer.getFilesPaged(
      selectedMediaTypes,
      offset,
      limit,
    );
  }, [selectedMediaTypes]);

  const onCompleteWrapper = useCallback(() => {
    dispatch(setIndexMediaTypesKey(selectedMediaTypesKeyRef.current));
    onCompleteRef.current?.();
    dispatch(setIndexReady(true));
  }, []);

  // Викликаємо універсальний хук, передаючи адаптер як аргумент
  const { load, reload, isLoading, error, loadingDone } =
    usePagedLoader<IndexedFile>(
      fetcher,
      adaptIndexedItemIntoDirItem,
      setItems,
      1000,
      5000,
      100,
      isActive,
      onCompleteWrapper,
    );

  const loadWrapper = useCallback(async (preferCache?: boolean) => {
    if (
      preferCache &&
      isIndexReady &&
      indexMediaTypesKeyRef.current === selectedMediaTypesKey
    ) {
      onCompleteWrapper();
      return;
    }
    await load();
  }, [load, isIndexReady, onCompleteWrapper, selectedMediaTypesKey]);

  useEffect(() => {
    const mediaTypesChanged =
      previousMediaTypesKeyRef.current !== selectedMediaTypesKey;
    previousMediaTypesKeyRef.current = selectedMediaTypesKey;

    if (!mediaTypesChanged) {
      return;
    }

    dispatch(setIndexFiles([]));
    dispatch(setIndexMediaTypesKey(null));

    if (isActive) {
      void loadWrapper();
    }
  }, [dispatch, isActive, loadWrapper, selectedMediaTypesKey]);

  useEffect(() => {
    if (previousIndexRevisionRef.current === indexRevision || !isActive) {
      return;
    }

    previousIndexRevisionRef.current = indexRevision;
    void reload();
  }, [indexRevision, isActive, reload]);

  return {
    isActive,
    load: loadWrapper,
    dirItems: items,
    layoutItems,
    isLoading,
    error,
    loadingDone,
    hasFiles: items.length > 0,
  };
};
