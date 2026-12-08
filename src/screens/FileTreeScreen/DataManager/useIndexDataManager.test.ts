import React from 'react';
import { NativeModules } from 'react-native';
import { act, create } from 'react-test-renderer';
import { useDispatch, useSelector } from 'react-redux';
import type { IndexedFile } from '../../../services/FileApi';
import type { AppDispatch, RootState } from '../../../store';
import type { MediaType } from '../../../store/fileTreeSlice';
import { useIndexDataManager } from './useIndexDataManager';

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
});
