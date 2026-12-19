import React from 'react';
import { StyleProp, TextStyle, View } from 'react-native';
import { IconButton, IconButtonProps, Text } from 'react-native-paper';
import { useTheme } from '../../../theme';

const ActionButton: React.FC<
  IconButtonProps & { text: string; textStyle?: StyleProp<TextStyle> }
> = ({ text, style, textStyle, ...props }) => {
  const theme = useTheme();
  return (
    <View style={{ justifyContent: 'center', alignItems: 'center', height: 45 }}>
      <IconButton {...props} style={{ marginBottom: -5 }} />
      <Text
        variant="labelSmall"
        style={[{ fontFamily: theme.regularText }, textStyle]}>
        {text}
      </Text>
    </View>
  );
};

export default ActionButton;
