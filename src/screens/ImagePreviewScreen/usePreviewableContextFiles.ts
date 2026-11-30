import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { FileApi, type DirItem } from '../../services/FileApi';
import { RootState } from '../../store';
import { resolveFilePaths } from '../../store/fileDataSlice';
import { FileManagerPath } from '../../common/types/navigation';

const EMPTY_PATHS: string[] = [];
const EMPTY_FILE_RECORD: Record<string, DirItem> = {};

export const usePreviewableContextFiles = ({ sort, route, source: sourceOverride, searchQuery = '' }: FileManagerPath
) => {
  const reduxSource = useSelector((state: RootState) => state.fileTree.source);
  const source = sourceOverride ?? reduxSource;
  const indexPaths = useSelector(
    (state: RootState) => state.fileData.indexFiles,
  );
  const searchPaths = useSelector(
    (state: RootState) => state.fileData.searchFiles,
  );
  const fileRecord = useSelector(
    (state: RootState) => state.fileData.fileRecord || EMPTY_FILE_RECORD,
  );

  const parentPath = FileApi.getParentDirectoryPath(route);
  const storedPaths = useSelector(
    (state: RootState) =>
      state.fileData.directories[parentPath] || EMPTY_PATHS,
  );

  // Обчислюємо відфільтровані та відсортовані файли залежно від контексту
  const imagesInFolderSorted = useMemo(() => {
    if (source === 'search') {
      const rawPaths = searchQuery.trim() ? searchPaths : indexPaths;
      const rawData = resolveFilePaths(rawPaths, fileRecord);
      return rawData
        .filter(item => FileApi.isFileViewable(item));
    }

    const dirItems = resolveFilePaths(storedPaths, fileRecord);
    return FileApi.sortDirItems(dirItems, sort).filter(
      FileApi.isFileViewable,
    );
  }, [
    source,
    searchQuery,
    searchPaths,
    indexPaths,
    storedPaths,
    fileRecord,
    sort,
  ]);

  return {
    imagesInFolderSorted,
    parentPath,
  };
};