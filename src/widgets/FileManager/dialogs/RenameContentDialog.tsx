import React, { useEffect, useMemo, useState } from 'react';
import { Button, Dialog, Portal, Text } from 'react-native-paper';
import { useFileManager } from '../FileManagerContext';
import { FileApi } from '../../../services/FileApi';
import { useTranslation } from 'react-i18next';
import { useExceptionHandler } from '../../../common/components/ExceptionHandler';
import { useItemExists } from '../useItemExists';
import { useTheme } from '../../../theme';
import TextInput from '../../../common/components/TextInput';

const RenameContentDialog: React.FC = () => {
  const theme = useTheme();
  const fileManager = useFileManager();
  const exceptionHandler = useExceptionHandler();

  const [text, setText] = useState('');
  const [textReady, setTextReady] = useState(false);

  const { t } = useTranslation();
  const { exists, loading } = useItemExists(
    FileApi.getParentDirectoryPath(fileManager.renameDialogItem?.path ?? ''),
    text,
  );
  const valueUntoched = text === fileManager.renameDialogItem?.name;
  const error = useMemo(() => {
    if (valueUntoched) {
      return '';
    }
    if (exists) {
      return t('nameAlreadyExists');
    }
    return '';
  }, [exists, valueUntoched]);

  useEffect(() => {
    setText(fileManager.renameDialogItem?.name ?? '');
    setTimeout(() => {
      setTextReady(true);
    }, 100);
    return () => {
      setTextReady(false);
    };
  }, [fileManager.renameDialogItem]);

  if (!fileManager.renameDialogItem) {
    return null;
  }
  const hideDialog = () => {
    fileManager.setRenameDialogActive(null);
    setTextReady(false);
  };
  return (
    <Portal>
      <Dialog
        visible={!!fileManager.renameDialogItem}
        onDismiss={hideDialog}
        style={theme.dialogContainer}>
        <Dialog.Title>{t('renameConfirm')}</Dialog.Title>
        <Dialog.Content>
          {textReady && (
            <TextInput
              label={t('rename')}
              // uncontrolled due to https://github.com/callstack/react-native-paper/issues/2565
              // value={text}
              onChangeText={setText}
              defaultValue={text}
              error={exists && !loading && !valueUntoched}
            />
          )}
          {error && !valueUntoched ? (
            <Text style={{ color: theme.errorTextColor }}>{error}</Text>
          ) : null}
        </Dialog.Content>
        <Dialog.Actions>
          <Button
            textColor={theme.selectionColor}
            disabled={!text || loading || exists || valueUntoched}
            onPress={async () => {
              hideDialog();
              await FileApi.renameItem(
                fileManager.renameDialogItem!,
                text,
              ).catch(exceptionHandler.handleError);
              fileManager.setReloadRequired(true);
            }}>
            {t('done')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
};

export default RenameContentDialog;
