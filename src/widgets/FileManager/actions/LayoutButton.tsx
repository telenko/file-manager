import React from 'react';
import { View } from 'react-native';
import { ToggleButton } from 'react-native-paper';
import { useFileManager } from '../FileManagerContext';
import { useTheme } from '../../../theme';

const LayoutButton = () => {
  const theme = useTheme();
  const fileManager = useFileManager();

  return (
    <View
      style={{
        backgroundColor: theme.toggleBgColor,
        flexDirection: 'row',
        borderRadius: theme.radii.small,
      }}>
      <ToggleButton.Group
        onValueChange={v => {
          if (v && v !== fileManager.layout) {
            fileManager.setLayout(v);
          }
        }}
        value={fileManager.layout}>
        <ToggleButton
          size={theme.toggleBtnWidth}
          style={{ height: theme.toggleBtnHeight }}
          icon="view-list"
          value="list"
        />
        <ToggleButton
          size={theme.toggleBtnWidth}
          style={{ height: theme.toggleBtnHeight }}
          icon="view-grid"
          value="grid"
        />
      </ToggleButton.Group>
    </View>
  );
};

export default LayoutButton;
