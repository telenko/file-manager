import React from 'react';
import { NativeModules } from 'react-native';
import { act, create } from 'react-test-renderer';
import { useDispatch, useSelector } from 'react-redux';
import type { IndexedFile } from '../../../services/FileApi';
import type { AppDispatch, RootState } from '../../../store';
import type { MediaType } from '../../../store/fileTreeSlice';
import type { DataManagerType } from './DataManagerType';
import {
  adaptIndexedItemIntoDirItem,
  useIndexDataManager,
} from './useIndexDataManager';

jest.mock('react-redux', () => ({
  useDispatch: jest.fn(),
  useSelector: jest.fn(),
}));

jest.mock('react-native', () => ({
  NativeModules: {
    FileIndexer: {
      getFilesPaged: jest.fn(),
    },
  },
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { resolvedLanguage: 'en', language: 'en' },
  }),
}));

const getFilesPaged = jest.mocked(NativeModules.FileIndexer.getFilesPaged);
let mockState: RootState;
let dispatchMock: jest.Mock;
let managerSnapshot: DataManagerType;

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
    indexMediaTypesKey: 'IMAGE',
    indexRevision: 0,
    searchFiles: [],
    indexReady: true,
  },
};

const IndexHookHarness = () => {
  useIndexDataManager({
    route: '',
    mode: 'tree',
    source: 'search',
    isActive: true,
  });
  return null;
};

const AutoLoadingIndexHookHarness = () => {
  const manager = useIndexDataManager({
    route: '',
    mode: 'tree',
    source: 'search',
    isActive: true,
  });
  React.useEffect(() => {
    void manager.load();
  }, [manager.load]);
  return null;
};

const RefreshableIndexHookHarness = () => {
  managerSnapshot = useIndexDataManager({
    route: '',
    mode: 'tree',
    source: 'search',
    isActive: true,
  });
  return null;
};

const videoFile: IndexedFile = {
  id: 1,
  filePath: '/storage/video.mp4',
  fileName: 'video.mp4',
  mediaType: 'VIDEO',
  lastModified: 0,
  fileSize: 10,
  parentPath: '/storage',
};

describe('useIndexDataManager media filters', () => {
  beforeEach(() => {
    mockState = initialState as unknown as RootState;
    dispatchMock = jest.fn();
    getFilesPaged.mockReset().mockResolvedValue([videoFile]);
    jest
      .mocked(useSelector)
      .mockImplementation(selector => selector(mockState));
    jest.mocked(useDispatch).mockReturnValue(dispatchMock as AppDispatch);
  });

  it('adapts extensionless index entries as files and preserves their size', () => {
    const item = adaptIndexedItemIntoDirItem({
      ...videoFile,
      filePath: '/storage/recording',
      fileName: 'recording',
      fileSize: 2048,
    });

    expect(item).toMatchObject({
      path: '/storage/recording',
      size: 2048,
      isFile: true,
      isDirectory: false,
    });
  });

  it('re-queries the native index with the updated media types', async () => {
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(IndexHookHarness));
    });

    await act(async () => {
      mockState = {
        ...mockState,
        fileTree: {
          ...mockState.fileTree,
          selectedMediaTypes: ['VIDEO'],
        },
      };
      renderer.update(React.createElement(IndexHookHarness));
      await Promise.resolve();
    });

    expect(getFilesPaged).toHaveBeenCalledWith(['VIDEO'], 0, 1000);
    expect(dispatchMock).toHaveBeenCalledWith({
      type: 'fileData/setIndexFiles',
      payload: [],
    });
    expect(dispatchMock).toHaveBeenCalledWith({
      type: 'fileData/setIndexMediaTypesKey',
      payload: 'VIDEO',
    });

    act(() => {
      renderer.unmount();
    });
  });

  it('reloads indexed files when the native index changes', async () => {
    let resolveInitialFetch!: (items: IndexedFile[]) => void;
    getFilesPaged
      .mockReset()
      .mockImplementationOnce(
        () =>
          new Promise<IndexedFile[]>(resolve => {
            resolveInitialFetch = resolve;
          }),
      )
      .mockResolvedValueOnce([videoFile]);

    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(AutoLoadingIndexHookHarness));
      await Promise.resolve();
    });

    expect(getFilesPaged).toHaveBeenCalledTimes(1);
    dispatchMock.mockClear();

    await act(async () => {
      mockState = {
        ...mockState,
        fileData: {
          ...mockState.fileData,
          indexRevision: 1,
        },
      };
      renderer.update(React.createElement(AutoLoadingIndexHookHarness));
      await Promise.resolve();
    });

    expect(getFilesPaged).toHaveBeenCalledTimes(2);
    expect(getFilesPaged).toHaveBeenCalledWith(['IMAGE'], 0, 1000);
    expect(dispatchMock).toHaveBeenCalledWith({
      type: 'fileData/setIndexFiles',
      payload: [expect.objectContaining({ path: videoFile.filePath })],
    });

    await act(async () => {
      resolveInitialFetch([{ ...videoFile, filePath: '/storage/stale.jpg' }]);
      await Promise.resolve();
    });

    expect(dispatchMock).not.toHaveBeenCalledWith({
      type: 'fileData/setIndexFiles',
      payload: [expect.objectContaining({ path: '/storage/stale.jpg' })],
    });

    act(() => {
      renderer!.unmount();
    });
  });

  it('reloads the index when the user explicitly refreshes', async () => {
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(RefreshableIndexHookHarness));
    });

    await act(async () => {
      await managerSnapshot.refresh!();
    });
    expect(getFilesPaged).toHaveBeenCalledWith(['IMAGE'], 0, 1000);

    act(() => {
      renderer!.unmount();
    });
  });
});
