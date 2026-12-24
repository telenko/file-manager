import { configureStore } from '@reduxjs/toolkit';
import { Platform } from 'react-native';
import {
  areModelFilesDownloaded,
  disableAiModels,
  downloadModelFiles,
  initializeAiModels,
  isAiModelsEnabled,
} from '../services/ModelDownloadService';
import {
  disableAiAssistant,
  enableAiAssistant,
  loadAiAssistantState,
} from './aiAssistantSlice';
import { rootReducer } from './index';

jest.mock('../services/ModelDownloadService', () => ({
  areModelFilesDownloaded: jest.fn(),
  disableAiModels: jest.fn(),
  downloadModelFiles: jest.fn(),
  initializeAiModels: jest.fn(),
  isAiModelsEnabled: jest.fn(),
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

  it('hydrates the enabled choice and ready state from persisted models via native API', async () => {
    jest.mocked(isAiModelsEnabled).mockResolvedValue(true);
    jest.mocked(areModelFilesDownloaded).mockResolvedValue(true);
    jest.mocked(initializeAiModels).mockResolvedValue(undefined);

    const store = configureStore({ reducer: rootReducer });
    await store.dispatch(loadAiAssistantState());

    expect(isAiModelsEnabled).toHaveBeenCalled();
    expect(store.getState().aiAssistant).toMatchObject({
      enabled: true,
      modelsDownloaded: true,
      hydrated: true,
      status: 'ready',
    });
  });

  it('disables AI assistant and transitions status to downloaded when models remain in folder', async () => {
    jest.mocked(disableAiModels).mockResolvedValue(undefined);
    jest.mocked(areModelFilesDownloaded).mockResolvedValue(true);

    const store = configureStore({ reducer: rootReducer });
    await store.dispatch(disableAiAssistant());

    expect(disableAiModels).toHaveBeenCalled();
    expect(store.getState().aiAssistant).toMatchObject({
      enabled: false,
      modelsDownloaded: true,
      status: 'downloaded',
    });
  });
});
