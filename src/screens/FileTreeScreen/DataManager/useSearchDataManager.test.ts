import React from 'react';
import { NativeModules } from 'react-native';
import { act, create } from 'react-test-renderer';
import { FileApi, type DirItem, type SearchFile } from '../../../services/FileApi';
import type { AppDispatch, RootState } from '../../../store';
import type { MediaType } from '../../../store/fileTreeSlice';
import { useDispatch, useSelector } from 'react-redux';

jest.mock('react-redux', () => ({
  useDispatch: jest.fn(),
  useSelector: jest.fn(),
}));

jest.mock('react-native', () => ({
  NativeModules: {
    SearchFilesModule: {
      searchFiles: jest.fn(),
    },
  },
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { resolvedLanguage: 'en', language: 'en' },
  }),
}));

jest.mock('../../../services/FileApi', () => ({
  FileApi: {
    getMetadata: jest.fn(),
  },
}));

import {
  adaptEmbeddingItemIntoDirItem,
  resolveSearchResultIntoDirItem,
  useSearchDataManager,
} from './useSearchDataManager';

const searchFiles = jest.mocked(NativeModules.SearchFilesModule.searchFiles);
let mockState: RootState;

const SearchHookHarness = () => {
  useSearchDataManager({
    route: '',
    mode: 'tree',
    source: 'search',
    searchQuery: 'mountain',
    isActive: true,
  });
  return null;
};

const createSearchFile = (filePath: string): SearchFile => ({
  id: 1,
  filePath,
  fileName: filePath.split('/').pop() ?? '',
  mediaType: 'IMAGE',
  frameTimeMs: 0,
  pageIndex: 0,
  lastModified: 100,
});

describe('adaptEmbeddingItemIntoDirItem', () => {
  it('uses the existing file record when available', () => {
    const filePath = '/storage/photos/image.jpg';
    const fileRecord: Record<string, DirItem> = {
      [filePath]: {
        name: 'image.jpg',
        path: filePath,
        size: 1024,
        isFile: true,
        isDirectory: false,
        mtimeMs: 200,
      },
    };

    expect(adaptEmbeddingItemIntoDirItem(createSearchFile(filePath), fileRecord))
      .toBe(fileRecord[filePath]);
  });

  it('rejects search results when the file is missing from the record', () => {
    expect(
      adaptEmbeddingItemIntoDirItem(
        createSearchFile('/storage/photos/image.jpg'),
      ),
    ).toBeNull();
  });

  it('loads metadata for search results missing from the current file list', async () => {
    const filePath = '/storage/photos/image.jpg';
    const item: DirItem = {
      name: 'image.jpg',
      path: filePath,
      size: 1024,
      isFile: true,
      isDirectory: false,
    };
    const getMetadata = jest.mocked(FileApi.getMetadata);
    getMetadata.mockResolvedValue(item);

    await expect(
      resolveSearchResultIntoDirItem(createSearchFile(filePath)),
    ).resolves.toBe(item);
    expect(getMetadata).toHaveBeenCalledWith(filePath);

    getMetadata.mockReset();
  });

  it('uses the search result filename when metadata has no name', async () => {
    const filePath = '/storage/photos/image.jpg';
    const item: DirItem = {
      name: '',
      path: filePath,
      size: 1024,
      isFile: true,
      isDirectory: false,
    };
    const getMetadata = jest.mocked(FileApi.getMetadata);
    getMetadata.mockResolvedValue(item);

    await expect(
      resolveSearchResultIntoDirItem(createSearchFile(filePath)),
    ).resolves.toMatchObject({ name: 'image.jpg' });

    getMetadata.mockReset();
  });

  it('uses the search result filename for cached items with no name', () => {
    const filePath = '/storage/photos/image.jpg';
    const item: DirItem = {
      name: '',
      path: filePath,
      size: 1024,
      isFile: true,
      isDirectory: false,
    };

    expect(
      adaptEmbeddingItemIntoDirItem(createSearchFile(filePath), {
        [filePath]: item,
      }),
    ).toMatchObject({ name: 'image.jpg' });
  });
});

describe('useSearchDataManager media filters', () => {
  const initialState = {
    fileTree: {
      route: '',
      source: 'search',
      mode: 'tree',
      selectedPaths: [],
      selectedMediaTypes: ['IMAGE'] as MediaType[],
    },
    fileData: {
      fileRecord: {},
      fileReferenceCounts: {},
      directories: {},
      videoPreviews: {},
      indexFiles: [],
      searchFiles: [],
      indexReady: false,
    },
  };

  beforeEach(() => {
    jest.useFakeTimers();
    mockState = initialState as unknown as RootState;
    searchFiles.mockReset().mockResolvedValue([]);
    jest.mocked(FileApi.getMetadata).mockReset();
    jest
      .mocked(useSelector)
      .mockImplementation(selector => selector(mockState));
    jest.mocked(useDispatch).mockReturnValue(jest.fn() as AppDispatch);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('immediately reruns the current search with newly selected media types', async () => {
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(SearchHookHarness));
    });

    expect(searchFiles).not.toHaveBeenCalled();

    await act(async () => {
      mockState = {
        ...mockState,
        fileTree: {
          ...mockState.fileTree,
          selectedMediaTypes: ['VIDEO'],
        },
      };
      renderer.update(React.createElement(SearchHookHarness));
      await Promise.resolve();
    });

    expect(searchFiles).toHaveBeenCalledWith(
      'mountain',
      { mediaTypes: ['VIDEO'] },
      null,
      0,
      50,
    );

    act(() => {
      renderer.unmount();
    });
  });
});
