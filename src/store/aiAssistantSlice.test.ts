import { configureStore } from '@reduxjs/toolkit';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  areModelFilesDownloaded,
  downloadModelFiles,
  initializeAiModels,
} from '../services/ModelDownloadService';
import {
  enableAiAssistant,
  loadAiAssistantState,
} from './aiAssistantSlice';
import { rootReducer } from './index';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
  },
}));

jest.mock('../services/ModelDownloadService', () => ({
  areModelFilesDownloaded: jest.fn(),
  downloadModelFiles: jest.fn(),
  initializeAiModels: jest.fn(),
}));

const originalPlatformOs = Platform.OS;

describe('aiAssistantSlice', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'android',
    });
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: originalPlatformOs,
    });
  });

  it('keeps the enabled and ready state in Redux after enabling', async () => {
    jest.mocked(AsyncStorage.setItem).mockResolvedValue(undefined);
    jest.mocked(downloadModelFiles).mockImplementation(async onProgress => {
      onProgress(60);
      return '/models';
    });
    jest.mocked(initializeAiModels).mockResolvedValue(undefined);

    const store = configureStore({ reducer: rootReducer });
    await store.dispatch(enableAiAssistant());

    expect(store.getState().aiAssistant).toMatchObject({
      enabled: true,
      modelsDownloaded: true,
      progress: 60,
      status: 'ready',
    });
  });

  it('hydrates the enabled choice and ready state from persisted models', async () => {
    jest.mocked(AsyncStorage.getItem).mockResolvedValue('true');
    jest.mocked(areModelFilesDownloaded).mockResolvedValue(true);
    jest.mocked(initializeAiModels).mockResolvedValue(undefined);

    const store = configureStore({ reducer: rootReducer });
    await store.dispatch(loadAiAssistantState());

    expect(store.getState().aiAssistant).toMatchObject({
      enabled: true,
      modelsDownloaded: true,
      hydrated: true,
      status: 'ready',
    });
  });
});
