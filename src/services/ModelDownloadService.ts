import { APP_SHARED_SECRET, MODEL_DOWNLOAD_URL, USE_MODEL_FOLDER } from '@env';
import * as RNFS from 'react-native-fs';
import { NativeModules, Platform } from 'react-native';

const MODEL_DOWNLOAD_ENDPOINT =
  MODEL_DOWNLOAD_URL ||
  'https://ir6hes7rtobrjra4cj7pw2ixxy0nyosf.lambda-url.eu-central-1.on.aws/';

const MODEL_FILES = [
  'model_text.onnx',
  'model_vision.onnx',
  'text_tokenizer.json',
] as const;

const getModelDirectory = (): string => {
  const configuredDirectory = USE_MODEL_FOLDER?.trim();
  if (Platform.OS === 'android' && configuredDirectory) {
    return configuredDirectory
      .replace(/\\/g, '/')
      .replace(/\/+/g, '/')
      .replace(/\/$/, '');
  }

  const baseDirectory =
    Platform.OS === 'android'
      ? RNFS.DocumentDirectoryPath
      : RNFS.CachesDirectoryPath;
  return `${baseDirectory.replace(/\/$/, '')}/file-manager-models`;
};

const modelFilePath = (directory: string, fileName: string): string =>
  `${directory}/${fileName}`;

export const areModelFilesDownloaded = async (
  directory = getModelDirectory(),
): Promise<boolean> => {
  const fileStates = await Promise.all(
    MODEL_FILES.map(async fileName => {
      const path = modelFilePath(directory, fileName);
      if (!(await RNFS.exists(path))) {
        return false;
      }

      const stat = await RNFS.stat(path);
      return stat.isFile() && stat.size > 0;
    }),
  );

  return fileStates.every(Boolean);
};

const hasDownloadUrls = (
  value: unknown,
): value is { urls: Record<(typeof MODEL_FILES)[number], string> } => {
  if (!value || typeof value !== 'object' || !('urls' in value)) {
    return false;
  }

  const urls = value.urls;
  if (!urls || typeof urls !== 'object') {
    return false;
  }

  return MODEL_FILES.every(fileName => {
    const url = (urls as Record<string, unknown>)[fileName];
    return typeof url === 'string' && url.startsWith('https://');
  });
};

export const downloadModelFiles = async (
  onProgress: (percentage: number) => void,
): Promise<string> => {
  const directory = getModelDirectory();
  const filesPresent = await Promise.all(
    MODEL_FILES.map(async fileName => {
      const path = modelFilePath(directory, fileName);
      if (!(await RNFS.exists(path))) {
        return false;
      }
      const stat = await RNFS.stat(path);
      return stat.isFile() && stat.size > 0;
    }),
  );

  if (filesPresent.every(Boolean)) {
    onProgress(100);
    return directory;
  }

  if (!APP_SHARED_SECRET?.trim()) {
    throw new Error('APP_SHARED_SECRET is missing from the root .env file.');
  }

  if (!(await RNFS.exists(directory))) {
    await RNFS.mkdir(directory);
  }

  const response = await fetch(MODEL_DOWNLOAD_ENDPOINT, {
    method: 'GET',
    headers: { 'x-app-secret': APP_SHARED_SECRET },
  });
  if (!response.ok) {
    throw new Error(
      `Could not get model download links (HTTP ${response.status}).`,
    );
  }

  const payload: unknown = await response.json();
  if (!hasDownloadUrls(payload)) {
    throw new Error('The model service returned an invalid download response.');
  }

  let completedFiles = filesPresent.filter(Boolean).length;
  onProgress(Math.round((completedFiles / MODEL_FILES.length) * 100));

  for (const fileName of MODEL_FILES) {
    const destination = modelFilePath(directory, fileName);
    if (filesPresent[MODEL_FILES.indexOf(fileName)]) {
      continue;
    }

    if (await RNFS.exists(destination)) {
      await RNFS.unlink(destination);
    }

    const temporaryPath = `${destination}.part`;
    if (await RNFS.exists(temporaryPath)) {
      await RNFS.unlink(temporaryPath);
    }

    const download = RNFS.downloadFile({
      fromUrl: payload.urls[fileName],
      toFile: temporaryPath,
      progressInterval: 250,
      progress: ({ bytesWritten, contentLength }) => {
        const fileProgress =
          contentLength > 0 ? Math.min(bytesWritten / contentLength, 1) : 0;
        onProgress(
          Math.round(
            ((completedFiles + fileProgress) / MODEL_FILES.length) * 100,
          ),
        );
      },
    });

    const result = await download.promise;
    if (result.statusCode < 200 || result.statusCode >= 300) {
      throw new Error(
        `Could not download ${fileName} (HTTP ${result.statusCode}).`,
      );
    }

    const stat = await RNFS.stat(temporaryPath);
    if (!stat.isFile() || stat.size === 0) {
      throw new Error(`Downloaded model file ${fileName} is empty.`);
    }

    await RNFS.moveFile(temporaryPath, destination);
    completedFiles += 1;
    onProgress(Math.round((completedFiles / MODEL_FILES.length) * 100));
  }

  if (!(await areModelFilesDownloaded(directory))) {
    throw new Error('One or more model files are missing after download.');
  }

  return directory;
};

export const initializeAiModels = async (): Promise<void> => {
  if (Platform.OS !== 'android') {
    throw new Error(
      'AI assistant tools are currently available on Android only.',
    );
  }

  const searchFilesModule = NativeModules.SearchFilesModule as
    | { initModel: () => Promise<boolean> }
    | undefined;
  if (!searchFilesModule?.initModel) {
    throw new Error('The AI model runtime is not available in this app build.');
  }

  await searchFilesModule.initModel();
};

export const disableAiModels = async (): Promise<void> => {
  if (Platform.OS !== 'android') {
    return;
  }

  const searchFilesModule = NativeModules.SearchFilesModule as
    | { disableModel: () => Promise<boolean> }
    | undefined;
  if (!searchFilesModule?.disableModel) {
    return;
  }

  await searchFilesModule.disableModel();
};

export const isAiModelsEnabled = async (): Promise<boolean> => {
  if (Platform.OS !== 'android') {
    return false;
  }

  const searchFilesModule = NativeModules.SearchFilesModule as
    | { isModelConfigured?: () => Promise<boolean> }
    | undefined;
  if (!searchFilesModule?.isModelConfigured) {
    return false;
  }

  try {
    return await searchFilesModule.isModelConfigured();
  } catch {
    return false;
  }
};

