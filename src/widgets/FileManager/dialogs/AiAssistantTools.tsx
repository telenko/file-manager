import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  ProgressBar,
  Text,
} from 'react-native-paper';
import { useTheme } from '../../../theme';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../../../store';
import {
  disableAiAssistant,
  enableAiAssistant,
} from '../../../store/aiAssistantSlice';

const AiAssistantTools: React.FC = () => {
  const theme = useTheme();
  const { t } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const { status, modelsDownloaded, progress, errorMessage } = useSelector(
    (state: RootState) => state.aiAssistant,
  );

  return (
    <View
      style={{
        marginVertical: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: theme.selectionColor,
        borderRadius: theme.radii.small,
      }}>
      <Text variant="titleMedium">{t('aiAssistantTools')}</Text>
      <Text style={{ marginTop: 4 }}>{t('aiAssistantToolsDescription')}</Text>

      {status === 'checking' ? (
        <ActivityIndicator
          style={{ marginTop: 12, alignSelf: 'flex-start' }}
          color={theme.selectionColor}
        />
      ) : null}

      {status === 'unavailable' ? (
        <Text style={{ marginTop: 8 }}>{t('aiAssistantAndroidOnly')}</Text>
      ) : null}

      {status === 'downloaded' ? (
        <Text style={{ marginTop: 8 }}>
          {t('aiAssistantAlreadyDownloaded')}
        </Text>
      ) : null}

      {status === 'ready' ? (
        <View style={{ marginTop: 8 }}>
          <Text>{t('aiAssistantReady')}</Text>
          <Button
            style={{ marginTop: 10, alignSelf: 'flex-start' }}
            mode="outlined"
            textColor={theme.selectionColor}
            onPress={() => void dispatch(disableAiAssistant())}>
            {t('aiAssistantDisable')}
          </Button>
        </View>
      ) : null}

      {status === 'working' ? (
        <View style={{ marginTop: 12 }}>
          <ProgressBar progress={progress / 100} color={theme.selectionColor} />
          <Text style={{ marginTop: 4 }}>
            {t('aiAssistantDownloadProgress', { percentage: progress })}
          </Text>
        </View>
      ) : null}

      {status === 'initializing' ? (
        <View
          style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center' }}>
          <ActivityIndicator color={theme.selectionColor} />
          <Text style={{ marginLeft: 8 }}>{t('aiAssistantInitializing')}</Text>
        </View>
      ) : null}

      {status === 'error' ? (
        <Text style={{ marginTop: 8, color: theme.errorTextColor }}>
          {errorMessage || t('aiAssistantError')}
        </Text>
      ) : null}

      {status !== 'checking' &&
      status !== 'unavailable' &&
      status !== 'ready' &&
      status !== 'working' &&
      status !== 'initializing' ? (
        <Button
          style={{ marginTop: 10, alignSelf: 'flex-start' }}
          mode="contained"
          buttonColor={theme.selectionColor}
          onPress={() => void dispatch(enableAiAssistant())}>
          {modelsDownloaded
            ? t('aiAssistantEnableDownloaded')
            : t('aiAssistantDownloadAndEnable')}
        </Button>
      ) : null}
    </View>
  );
};

export default AiAssistantTools;
