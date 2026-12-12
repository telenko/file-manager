import React, { useCallback } from 'react';
import { Button, Dialog, Portal, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../../../store';
import {
  queueDeleteConfirmation,
  removeDeleteConfirmation,
} from '../../../store/fileManagerSlice';
import { useTheme } from '../../../theme';

type ConfirmDelete = (itemCount: number) => Promise<boolean>;

const pendingConfirmations = new Map<
  string,
  (confirmed: boolean) => void
>();
let nextRequestId = 0;

export const useDeleteConfirmation = (): ConfirmDelete => {
  const dispatch = useDispatch<AppDispatch>();

  return useCallback(
    (itemCount: number) =>
      new Promise<boolean>(resolve => {
        const requestId = `delete-confirmation-${++nextRequestId}`;
        pendingConfirmations.set(requestId, resolve);
        dispatch(
          queueDeleteConfirmation({
            requestId,
            itemCount: Math.max(0, itemCount),
          }),
        );
      }),
    [dispatch],
  );
};

const DeleteConfirmationDialog: React.FC = () => {
  const theme = useTheme();
  const { t } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const activeRequest = useSelector(
    (state: RootState) => state.fileManager.deleteConfirmationQueue[0],
  );

  const finishRequest = useCallback(
    (confirmed: boolean) => {
      if (
        !activeRequest ||
        !pendingConfirmations.has(activeRequest.requestId)
      ) {
        return;
      }

      pendingConfirmations.get(activeRequest.requestId)?.(confirmed);
      pendingConfirmations.delete(activeRequest.requestId);
      dispatch(removeDeleteConfirmation(activeRequest.requestId));
    },
    [activeRequest, dispatch],
  );

  if (!activeRequest) {
    return null;
  }

  return (
    <Portal>
      <Dialog
        visible
        dismissable
        onDismiss={() => finishRequest(false)}
        style={theme.dialogContainer}>
        <Dialog.Title>{t('delete')}</Dialog.Title>
        <Dialog.Content>
          <Text
            variant="bodyLarge"
            style={{ color: theme.textColor, lineHeight: 24 }}>
            {activeRequest.itemCount === 1
              ? t('deleteConfirm')
              : t('deleteConfirmPlural', { n: activeRequest.itemCount })}
          </Text>
        </Dialog.Content>
        <Dialog.Actions>
          <Button
            onPress={() => finishRequest(false)}
            textColor={theme.secondaryTextColor}
            accessibilityRole="button"
            accessibilityLabel={t('cancel')}>
            {t('cancel')}
          </Button>
          <Button
            mode="contained"
            onPress={() => finishRequest(true)}
            buttonColor={theme.errorColor}
            textColor={theme.negativeColor}
            accessibilityRole="button"
            accessibilityLabel={t('delete')}>
            {t('delete')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
};

export default DeleteConfirmationDialog;
