import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Platform } from 'react-native';
import {
  areModelFilesDownloaded,
  disableAiModels,
  downloadModelFiles,
  initializeAiModels,
  isAiModelsEnabled,
} from '../services/ModelDownloadService';
import type { AppThunk } from '.';

export type AiAssistantStatus =
  | 'checking'
  | 'missing'
  | 'downloaded'
  | 'ready'
  | 'working'
  | 'initializing'
  | 'unavailable'
  | 'error';

type AiAssistantState = {
  status: AiAssistantStatus;
  modelsDownloaded: boolean;
  enabled: boolean;
  progress: number;
  errorMessage: string;
  hydrated: boolean;
  loading: boolean;
};

const initialState: AiAssistantState = {
  status: 'checking',
  modelsDownloaded: false,
  enabled: false,
  progress: 0,
  errorMessage: '',
  hydrated: false,
  loading: false,
};

const aiAssistantSlice = createSlice({
  name: 'aiAssistant',
  initialState,
  reducers: {
    setAiAssistantStatus(state, action: PayloadAction<AiAssistantStatus>) {
      state.status = action.payload;
    },
    setAiAssistantModelsDownloaded(state, action: PayloadAction<boolean>) {
      state.modelsDownloaded = action.payload;
    },
    setAiAssistantEnabled(state, action: PayloadAction<boolean>) {
      state.enabled = action.payload;
    },
    setAiAssistantProgress(state, action: PayloadAction<number>) {
      state.progress = Math.max(0, Math.min(100, action.payload));
    },
    setAiAssistantError(state, action: PayloadAction<string>) {
      state.errorMessage = action.payload;
    },
    setAiAssistantHydrated(state, action: PayloadAction<boolean>) {
      state.hydrated = action.payload;
    },
    setAiAssistantLoading(state, action: PayloadAction<boolean>) {
      state.loading = action.payload;
    },
  },
});

export const {
  setAiAssistantStatus,
  setAiAssistantModelsDownloaded,
  setAiAssistantEnabled,
  setAiAssistantProgress,
  setAiAssistantError,
  setAiAssistantHydrated,
  setAiAssistantLoading,
} = aiAssistantSlice.actions;

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export const loadAiAssistantState = (): AppThunk<Promise<void>> =>
  async (dispatch, getState) => {
    const state = getState().aiAssistant;
    if (state.hydrated || state.loading) {
      return;
    }

    dispatch(setAiAssistantLoading(true));
    dispatch(setAiAssistantStatus('checking'));
    dispatch(setAiAssistantError(''));

    try {
      if (Platform.OS !== 'android') {
        dispatch(setAiAssistantStatus('unavailable'));
        return;
      }

      const [modelsDownloaded, enabled] = await Promise.all([
        areModelFilesDownloaded(),
        isAiModelsEnabled(),
      ]);
      dispatch(setAiAssistantModelsDownloaded(modelsDownloaded));
      dispatch(setAiAssistantEnabled(enabled));

      if (!modelsDownloaded) {
        dispatch(setAiAssistantStatus('missing'));
        return;
      }

      if (!enabled) {
        dispatch(setAiAssistantStatus('downloaded'));
        return;
      }

      dispatch(setAiAssistantStatus('initializing'));
      await initializeAiModels();
      dispatch(setAiAssistantStatus('ready'));
    } catch (error) {
      dispatch(setAiAssistantError(errorMessage(error)));
      dispatch(setAiAssistantStatus('error'));
    } finally {
      dispatch(setAiAssistantHydrated(true));
      dispatch(setAiAssistantLoading(false));
    }
  };

export const enableAiAssistant = (): AppThunk<Promise<void>> =>
  async dispatch => {
    if (Platform.OS !== 'android') {
      dispatch(setAiAssistantStatus('unavailable'));
      return;
    }

    dispatch(setAiAssistantStatus('working'));
    dispatch(setAiAssistantError(''));
    dispatch(setAiAssistantProgress(0));

    try {
      await downloadModelFiles(percentage => {
        dispatch(setAiAssistantProgress(percentage));
      });
      dispatch(setAiAssistantModelsDownloaded(true));
      dispatch(setAiAssistantStatus('initializing'));
      await initializeAiModels();
      dispatch(setAiAssistantEnabled(true));
      dispatch(setAiAssistantStatus('ready'));
    } catch (error) {
      dispatch(setAiAssistantError(errorMessage(error)));
      dispatch(setAiAssistantStatus('error'));
    }
  };

export const disableAiAssistant = (): AppThunk<Promise<void>> =>
  async dispatch => {
    if (Platform.OS !== 'android') {
      return;
    }

    dispatch(setAiAssistantStatus('working'));
    dispatch(setAiAssistantError(''));

    try {
      await disableAiModels();
      dispatch(setAiAssistantEnabled(false));

      const downloaded = await areModelFilesDownloaded();
      dispatch(setAiAssistantModelsDownloaded(downloaded));
      dispatch(setAiAssistantStatus(downloaded ? 'downloaded' : 'missing'));
    } catch (error) {
      dispatch(setAiAssistantError(errorMessage(error)));
      dispatch(setAiAssistantStatus('error'));
    }
  };

export default aiAssistantSlice.reducer;
