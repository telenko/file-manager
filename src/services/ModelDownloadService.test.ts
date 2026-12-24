import * as RNFS from 'react-native-fs';
import { NativeModules, Platform } from 'react-native';
import {
  disableAiModels,
  downloadModelFiles,
  isAiModelsEnabled,
} from './ModelDownloadService';

jest.mock('react-native-fs', () => ({
  CachesDirectoryPath: '/app/cache',
  DocumentDirectoryPath: '/app/files',
  exists: jest.fn(),
  stat: jest.fn(),
  mkdir: jest.fn(),
  unlink: jest.fn(),
  downloadFile: jest.fn(),
  moveFile: jest.fn(),
}));

const originalPlatformOs = Platform.OS;

describe('downloadModelFiles', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'android',
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: originalPlatformOs,
    });
  });

  it('does not request model links when all three files already exist', async () => {
    const statResult: Awaited<ReturnType<typeof RNFS.stat>> = {
      name: 'model',
      path: '/app/files/file-manager-models/model',
      size: 1,
      mode: 0,
      ctime: 0,
      mtime: 0,
      originalFilepath: '/app/files/file-manager-models/model',
      isFile: () => true,
      isDirectory: () => false,
    };
    jest.mocked(RNFS.exists).mockResolvedValue(true);
    jest.mocked(RNFS.stat).mockResolvedValue(statResult);
    const onProgress = jest.fn();

    await expect(downloadModelFiles(onProgress)).resolves.toBe(
      '/app/files/file-manager-models',
    );

    expect(global.fetch).not.toHaveBeenCalled();
    expect(onProgress).toHaveBeenCalledWith(100);
  });

  it('calls disableModel on NativeModules.SearchFilesModule', async () => {
    const mockDisableModel = jest.fn().mockResolvedValue(true);
    NativeModules.SearchFilesModule = {
      disableModel: mockDisableModel,
    };

    await disableAiModels();

    expect(mockDisableModel).toHaveBeenCalled();
  });

  it('reads isModelConfigured from NativeModules.SearchFilesModule', async () => {
    const mockIsModelConfigured = jest.fn().mockResolvedValue(true);
    NativeModules.SearchFilesModule = {
      isModelConfigured: mockIsModelConfigured,
    };

    const enabled = await isAiModelsEnabled();

    expect(mockIsModelConfigured).toHaveBeenCalled();
    expect(enabled).toBe(true);
  });
});
