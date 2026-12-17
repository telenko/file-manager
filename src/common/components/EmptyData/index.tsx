import React from 'react';
import { View } from 'react-native';
import { Icon, Text } from 'react-native-paper';
import { useTheme } from '../../../theme';

const EmptyData = ({ message }: { message: string }) => {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        flex: 1,
      }}>
      <Icon size={theme.sizes.NO_DATA_ICON} color={theme.fileDescriptionColor} source={'alert-circle-outline'} />
      <Text style={{ fontFamily: theme.regularText, marginTop: 10 }}>{message}</Text>
    </View>
  );
};

export default EmptyData;
