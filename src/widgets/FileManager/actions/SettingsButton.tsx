import React from 'react';
import { useFileManager } from '../FileManagerContext';
import { IconButton } from 'react-native-paper';
import { useTheme } from '../../../theme';

const SettingsButton: React.FC = () => {
  const theme = useTheme();
  const fileManager = useFileManager();

  return (
    <IconButton
      onPress={() => fileManager.setSettingsOpen(true)}
      size={theme.sizes.HEADER_ICON}
      style={{ height: theme.sizes.HEADER_ICON }}
      icon={'cog-outline'}
    />
  );
};

export default SettingsButton;
