import React from 'react';
import { useTranslation } from 'react-i18next';
import { useFileManager } from '../FileManagerContext';
import {
  Button,
  Dialog,
  IconButton,
  Portal,
  ProgressBar,
  Switch,
  Text,
} from 'react-native-paper';
import {
  Linking,
  View,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { APP_LINK_SELF_URL } from '../settings';
import { useTheme } from '../../../theme';
import Popover from 'react-native-popover-view';
import { useSelector } from 'react-redux';
import { RootState } from '../../../store';
import AiAssistantTools from './AiAssistantTools';

const SettingsDialog: React.FC = () => {
  const theme = useTheme();
  const fileManager = useFileManager();
  const { t } = useTranslation();
  const { height } = useWindowDimensions();

  const searchProgress = useSelector(
    (state: RootState) => state.fileManager.searchIndexProgress,
  );

  if (!fileManager.settingsOpen) {
    return null;
  }

  const hideDialog = () => fileManager.setSettingsOpen(false);

  return (
    <Portal>
      <Dialog
        visible={!!fileManager.settingsOpen}
        onDismiss={hideDialog}
        style={[
          theme.dialogContainer,
          { maxHeight: height * 0.9 },
        ]}>
        <Dialog.Title>{t('settings')}</Dialog.Title>

        <Dialog.ScrollArea
          style={{ flexShrink: 1 }}
          >
          <ScrollView
            contentContainerStyle={{
              paddingVertical: 8,
            }}
            showsVerticalScrollIndicator>
            <View>
              <ProgressBar
                progress={searchProgress.percentage / 100}
                color={theme.selectionColor}
              />
              <Text>
                {t('searchIndexingProgress', {
                  percentage: searchProgress.percentage,
                })}
              </Text>
            </View>

            <AiAssistantTools />

            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}>
              <Text>{t('storeLatestFolder')}</Text>

              <View style={{ marginRight: 'auto' }}>
                <Popover from={<IconButton icon="information" />}>
                  <View
                    style={{
                      padding: 10,
                      borderRadius: theme.radii.small,
                    }}>
                    <Text>{t('storeLatestFolderInfo')}</Text>
                  </View>
                </Popover>
              </View>

              <Switch
                color={theme.selectionColor}
                value={fileManager.storeLatestFolder}
                onValueChange={v => {
                  fileManager.setStoreLatestFolder(v);
                }}
              />
            </View>

            <Button
              style={{
                marginTop: 16,
                borderRadius: theme.radii.small,
              }}
              mode="outlined"
              textColor={theme.selectionColor}
              onPress={() => {
                Linking.openURL(APP_LINK_SELF_URL);
              }}>
              <Text>{t('checkForUpdates')}</Text>
            </Button>
          </ScrollView>
        </Dialog.ScrollArea>
      </Dialog>
    </Portal>
  );
};

export default SettingsDialog;