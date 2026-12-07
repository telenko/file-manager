import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '../../../theme';
import { IconButton } from 'react-native-paper';
import { NativeStackHeaderProps } from '@react-navigation/native-stack';

const AppHeader = ({
  navigation,
  route,
  options,
  back,
  style,
  headerBackColor,
}: NativeStackHeaderProps & {
  style?: StyleProp<ViewStyle>;
  headerBackColor?: string;
}) => {
  const theme = useTheme();
  const title =
    options.headerTitle !== undefined
      ? options.headerTitle
      : options.title !== undefined
      ? options.title
      : route.name;

  return (
    <View
      style={[
        styles.headerContainer,
        { backgroundColor: theme.surfaceColor },
        style,
      ]}>
      {back ? (
        <IconButton
          style={{ marginRight: -5 }}
          iconColor={headerBackColor}
          onPress={navigation.goBack}
          icon={'arrow-left'}
          size={24}
        />
      ) : null}
      {title ? (
        <Text
          style={[
            styles.headerTitle,
            {
              fontSize: theme.sizes.HEADER_TITLE_FONT,
              fontFamily: theme.regularText,
              color: theme.fileTitleColor,
            },
            options.headerTitleStyle,
          ]}>
          {title as string}
        </Text>
      ) : null}
      {options.headerLeft ? (
        // @ts-ignore
        <View style={styles.leftContainer}>{options.headerLeft()}</View>
      ) : null}

      {options.headerRight ? (
        // @ts-ignore
        <View style={styles.rightContainer}>{options.headerRight()}</View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 50,
    borderBottomWidth: 0,
    paddingHorizontal: 5,
    marginBottom: 3,
  },
  // @TODO Andrii think on copy/move title
  headerTitle: {
    flex: 1,
    marginLeft: 10,
  },
  rightContainer: {
    padding: 8,
    paddingRight: 0,
  },
  leftContainer: {
    padding: 8,
    paddingLeft: 5,
    marginTop: 3,
    marginRight: 'auto',
  },
});

export default AppHeader;
