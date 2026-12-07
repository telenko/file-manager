import React, { useState } from 'react';
import { Button, Dialog, Modal, Text } from 'react-native-paper';
import { ErrorType, FileManagerError } from '.';
import { useTheme } from '../../../theme';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Linking, ScrollView, View } from 'react-native';

const EMAIL = 'mangolik931@gmail.com';

const ErrorReport: React.FC<{
  error: FileManagerError | Error | any;
  onDismiss: () => void;
}> = ({ error, onDismiss }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Modal
      visible
      onDismiss={onDismiss}
      contentContainerStyle={{
        flex: 1,
        backgroundColor: theme.surfaceColor,
      }}>
      <SafeAreaView style={{ flex: 1 }}>
        <Text style={{ fontFamily: theme.strongText, fontSize: 20 }}>
          Please send email into "{EMAIL}" with topic "Error occured in File
          Manager app" and content below
        </Text>
        <ScrollView style={{ flex: 1 }}>
          <Text>{error.stack}</Text>
        </ScrollView>
      </SafeAreaView>
      <Button mode="outlined" onPress={onDismiss}>
        {t('ok')}
      </Button>
    </Modal>
  );
};

const ErrorModal: React.FC<{
  error: FileManagerError | Error | any;
  onDismiss: () => void;
}> = ({ error, onDismiss }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const [reportView, setReportView] = useState(false);
  return (
    <>
      <Dialog visible onDismiss={onDismiss} style={theme.dialogContainer}>
        <Dialog.Title>
          <Text
            style={{
              fontFamily: theme.strongText,
              color: theme.errorColor,
            }}>
            {t('errorOccured')}
          </Text>
        </Dialog.Title>
        <Dialog.Content>
          <Text
            style={{
              fontFamily: theme.mediumText,
              color: theme.errorTextColor,
            }}>
            {error.message ?? error}
          </Text>
        </Dialog.Content>
        <Dialog.Actions>
          {error.code !== ErrorType.FILE_API ? (
            <Button
              mode="contained"
              textColor={theme.selectionColor}
              onPress={() => {
                const subject = encodeURIComponent(`Error in File Manager app`);
                const details = encodeURIComponent(error.stack);
                const link = `mailto:${EMAIL}?subject=${subject}&body=${details}`;

                Linking.canOpenURL(link)
                  .then(supported => {
                    if (supported) {
                      Linking.openURL(link);
                    } else {
                      setReportView(true);
                    }
                  })
                  .catch(() => setReportView(true));
              }}>
              {t('report')}
            </Button>
          ) : null}

          <Button onPress={onDismiss}>{t('ok')}</Button>
        </Dialog.Actions>
      </Dialog>
      {reportView ? (
        <ErrorReport error={error} onDismiss={() => setReportView(false)} />
      ) : null}
    </>
  );
};

export default ErrorModal;
