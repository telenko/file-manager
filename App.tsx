import React, { PropsWithChildren, useEffect, useMemo } from 'react';
import {
  Platform,
  StatusBar,
  View,
  Text,
  Button,
  TextInput,
} from 'react-native';
import FileManager from './src/widgets/FileManager/FileManager';
import { useDeviceLocale } from './src/i18n/hooks/useDeviceLocale';
import {
  // Button,
  configureFonts,
  IconButton,
  MD3DarkTheme,
  MD3LightTheme,
  PaperProvider,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { FileApi } from './src/services/FileApi';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ExceptionHandler from './src/common/components/ExceptionHandler';
// @TODO Andrii get rid of unreliable library
import { SnackbarProvider } from 'react-native-paper-snackbar-stack';
import NoPermissionScreen from './src/common/components/NoPermissionScreen';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState, store } from './src/store';
import { setPermissionGranted } from './src/store/appSlice';

import { loadAiAssistantState } from './src/store/aiAssistantSlice';
import { startSearchIndexProgressSync } from './src/store/searchIndexProgress';
import { useTheme } from './src/theme';

const MAX_SNACK = 2;

const fontConfig = {
  customVariant: {
    fontFamily: Platform.select({
      default: 'OpenSans-Regular sans-serif arial',
    }) ?? 'OpenSans-Regular sans-serif arial',
    fontWeight: '200' as const,
    letterSpacing: 0.3,
    lineHeight: 22,
    fontSize: 20,
  },
};

const FontsProvider: React.FC<PropsWithChildren> = ({ children }) => {
  const appTheme = useTheme();
  const paperTheme = useMemo(() => {
    const baseTheme = appTheme.isDark ? MD3DarkTheme : MD3LightTheme;
    return {
      ...baseTheme,
      colors: {
        ...baseTheme.colors,
        primary: appTheme.selectionColor,
        background: appTheme.backgroundColor,
        surface: appTheme.surfaceColor,
        surfaceVariant: appTheme.surfaceVariantColor,
        onSurface: appTheme.textColor,
        onSurfaceVariant: appTheme.secondaryTextColor,
        error: appTheme.errorColor,
      },
      fonts: configureFonts({ config: fontConfig }),
    };
  }, [appTheme]);

  return <PaperProvider theme={paperTheme}>{children}</PaperProvider>;
};

/**
 * @TODO Andrii:
 * CURRENT RELEASE BUGS:
 *
 * FUTURE IMPROVEMENTS/BUGS(Not Critical):
 * [FIX_ONGOING][BUG] startup - 07-27 15:38:00.282 E/AndroidRuntime(30891): java.lang.RuntimeException: Unable to start activity ComponentInfo{com.telenko.filemanager/com.telenko.filemanager.MainActivity}: androidx.fragment.app.Fragment$f: Unable to instantiate fragment com.swmansion.rnscreens.t: calling Fragment constructor caused an exception
 * 1. delete in gallery behavior: keep gallery open
 * 2. add device details into error report
 * 3. video restart
 * [BUG?] - slow image opening on dev, thumbnail ImageViewer 1st?
 * make cancelable long operations with percentage visible
 * bad animation when copy/move just started (navigated)
 * wrong total size of storage? some memory size is missing, system one?
 * blocking delete - looks like unkink operation is sync and blocking UI
 * more smart sorting (remember + folders sorting)
 * grid media view for images/videos
 * [IMP] video player - flushes of black background
 */

const App = () => {
  const appTheme = useTheme();
  const dispatch = useDispatch<AppDispatch>();
  const permissionGranted = useSelector(
    (state: RootState) => state.app.permissionGranted,
  );
  useDeviceLocale();
  // const { t } = useTranslation();
  const askPermission = () =>
    FileApi.askForStoragePermission()
      .then(() => dispatch(setPermissionGranted(true)))
      .catch(e => {
        // do nothing here...
      });
  useEffect(() => {
    return dispatch(startSearchIndexProgressSync());
  }, [dispatch]);

  useEffect(() => {
    askPermission();
  }, []);

  useEffect(() => {
    if (!permissionGranted) {
      return;
    }

    void dispatch(loadAiAssistantState());
  }, [dispatch, permissionGranted]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar
        barStyle={appTheme.isDark ? 'light-content' : 'dark-content'}
        backgroundColor={appTheme.backgroundColor}
      />
      <SafeAreaProvider>
        <FontsProvider>
          {permissionGranted ? (
            <ExceptionHandler>
              <SnackbarProvider maxSnack={MAX_SNACK}>
                <FileManager />
              </SnackbarProvider>
            </ExceptionHandler>
          ) : (
            <NoPermissionScreen onGrantPermission={askPermission} />
          )}
        </FontsProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
};

const AppWithStore = () => (
  <Provider store={store}>
    <App />
  </Provider>
);

export default AppWithStore;
