import { NativeModules, Platform } from 'react-native';
import RnfsQueued from './RnfsQueued';
import { FileApi, type DirItem } from './FileApi';

jest.mock('./RnfsQueued', () => ({
  __esModule: true,
  default: {
    stat: jest.fn(),
    exists: jest.fn(),
    copyFile: jest.fn(),
    moveFile: jest.fn(),
    unlink: jest.fn(),
  },
  limitFileApi: (operation: () => unknown) => operation,
}));

jest.mock('react-native', () => ({
  NativeModules: {
    FileIndexer: {
      notifyFileSystemChanges: jest.fn().mockResolvedValue(undefined),
    },
  },
  Platform: { OS: 'android' },
}));

jest.mock('react-native-share', () => ({
  __esModule: true,
  default: {},
}));

jest.mock('./FileOpener', () => ({ FileOpener: { open: jest.fn() } }));
jest.mock('../i18n/i18n', () => ({
  __esModule: true,
  default: { t: (key: string) => key },
}));
jest.mock('../common/components/ExceptionHandler', () => ({
  ErrorType: { FILE_API: 'FILE_API' },
  FileManagerError: class extends Error {},
}));

const notifyFileSystemChanges = jest.mocked(
  NativeModules.FileIndexer.notifyFileSystemChanges,
);

const createStats = (
  path: string,
  isDirectory: boolean,
): Awaited<ReturnType<typeof RnfsQueued.stat>> => ({
  name: path.split('/').pop() ?? '',
  path,
  size: 12,
  mode: 0,
  ctime: 0,
  mtime: 0,
  originalFilepath: path,
  isDirectory: () => isDirectory,
  isFile: () => !isDirectory,
});

const fileStats = createStats('/source/image.jpg', false);
const directoryStats = createStats('/storage/emulated/0/Download', true);

describe('FileApi index notifications', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'android',
    });
  });

  it('notifies the index mediator after copying a file', async () => {
    jest
      .mocked(RnfsQueued.stat)
      .mockResolvedValueOnce(directoryStats)
      .mockResolvedValueOnce(fileStats);
    jest.mocked(RnfsQueued.exists).mockResolvedValue(false);
    jest.mocked(RnfsQueued.copyFile).mockResolvedValue(undefined);

    await FileApi._copyFileOrDirectory(
      '/source/image.jpg',
      '/storage/emulated/0/Download',
    );

    expect(RnfsQueued.copyFile).toHaveBeenCalledWith(
      '/source/image.jpg',
      '/storage/emulated/0/Download/image.jpg',
    );
    expect(notifyFileSystemChanges).toHaveBeenCalledWith(
      ['/storage/emulated/0/Download/image.jpg'],
      [],
    );
  });

  it('notifies both paths after moving a file', async () => {
    jest
      .mocked(RnfsQueued.stat)
      .mockRejectedValueOnce(new Error('Destination does not exist'))
      .mockResolvedValueOnce(fileStats);
    jest.mocked(RnfsQueued.exists).mockResolvedValue(false);
    jest.mocked(RnfsQueued.moveFile).mockResolvedValue(undefined);

    await FileApi.moveFileOrDirectory('/source/file.txt', '/target/file.txt');

    expect(notifyFileSystemChanges).toHaveBeenCalledWith(
      ['/target/file.txt'],
      ['/source/file.txt'],
    );
  });

  it('notifies the removed path after deleting a file', async () => {
    jest.mocked(RnfsQueued.unlink).mockResolvedValue(undefined);

    const item: DirItem = {
      name: 'file.txt',
      path: '/storage/emulated/0/file.txt',
      size: 12,
    };
    await FileApi.deleteItem(item);

    expect(notifyFileSystemChanges).toHaveBeenCalledWith(
      [],
      ['/storage/emulated/0/file.txt'],
    );
  });

  it('does not fail a completed filesystem operation when native reconciliation fails', async () => {
    jest.mocked(RnfsQueued.unlink).mockResolvedValue(undefined);
    notifyFileSystemChanges.mockRejectedValueOnce(
      new Error('native index unavailable'),
    );
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(
      FileApi.deleteItem({
        name: 'file.txt',
        path: '/storage/emulated/0/file.txt',
        size: 12,
      }),
    ).resolves.toBeUndefined();
    await Promise.resolve();

    expect(logError).toHaveBeenCalledWith(
      'Failed to notify the native index of filesystem changes',
      expect.any(Error),
    );
    logError.mockRestore();
  });
});
