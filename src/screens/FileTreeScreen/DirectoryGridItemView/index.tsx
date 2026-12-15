import React, { useCallback, useMemo } from 'react';
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { IconButton, Text, Icon } from 'react-native-paper';
import {
  FileApi,
  type DirItem as DirectoryItemType,
} from '../../../services/FileApi';
import { useTheme } from '../../../theme';
import { useNavigation } from '../../../common/hooks/useNavigation';
import {
  getRouteMetadatas,
  useFileManager,
} from '../../../widgets/FileManager';
import { type FileScreenProps } from '..';
import {
  useFileTreeActions,
  useIsMultiSelectActivated,
  useIsPathSelected,
} from '../FileTreeContext';
import { useExceptionHandler } from '../../../common/components/ExceptionHandler';
import VideoThumbnail from '../../../common/components/VideoThumbnail';
import { useGridColumns } from '../../../common/utils/layout';
import { specialFolderIcon } from '../specialFoldersIcons';
import { useSearchQueryRef } from '../SearchQueryContext';

type DirItemProps = {
  item: DirectoryItemType;
};


const DirectoryGridItemView: React.FC<DirItemProps> = ({ item }) => {
  const theme = useTheme();
  const iconRadius = theme.radii.small;
  const fileManager = useFileManager();
  const { selectPath, togglePath } = useFileTreeActions();
  const navigation = useNavigation();
  const searchQueryRef = useSearchQueryRef();
  const exceptionHandler = useExceptionHandler();
  // const { width } = useWindowDimensions();

  const { TILE_BASE, TILE_HEIGHT, TILE_DESCRIPTION_HEIGHT, TILE_GAP } = useGridColumns();

  const ICON_SIZE = TILE_BASE - 20;

  const routeMetadatas = getRouteMetadatas(navigation);
  const mode: FileScreenProps['route']['params']['mode'] = routeMetadatas?.mode;

  const operationsAllowed = mode !== 'copy' && mode !== 'move';
  const multiSelectActivated = useIsMultiSelectActivated();
  const isSelected = useIsPathSelected(item.path);

  // Optimized content rendering using useMemo
  const content = useMemo(() => {
    if (FileApi.isFileImage(item)) {
      return (
        <Image
          source={{ uri: `file://${item.path}` }}
          style={{ width: '100%', height: '100%', borderRadius: iconRadius }}
        />
      );
    }
    if (FileApi.isFileVideo(item)) {
      return (
        <VideoThumbnail
          file={item}
          width={TILE_BASE - TILE_GAP}
          iconRadius={iconRadius}
        />
      );
    }
    if (FileApi.isFileMusical(item)) {
      return (
        <Icon size={ICON_SIZE} source="file-music" color={theme.musicalFileColor} />
      );
    }
    if (item.path?.endsWith('.pdf')) {
      return (
        <Icon
          size={ICON_SIZE}
          source="file-pdf-box"
          color={theme.documentFileColor}
        />
      );
    }
    if (/\.docx?$/i.test(item.path ?? '')) {
      return (
        <Icon
          size={ICON_SIZE}
          source="file-word"
          color={theme.documentFileColor}
        />
      );
    }
    if (/\.xlsx?$/i.test(item.path ?? '')) {
      return (
        <Icon size={ICON_SIZE} source="file-excel" color={theme.xlxFileColor} />
      );
    }
    if (FileApi.isFileArchive(item)) {
      return (
        <Icon size={ICON_SIZE} source="archive-arrow-down" color={theme.archiveFileColor} />
      );
    }
    if (item.isDirectory) {
      return (
        <Icon
          size={ICON_SIZE - 10}
          color={theme.folderColor}
          source={specialFolderIcon(item.path) || 'folder'}
        />
      );
    }
    return <Icon size={ICON_SIZE} color={theme.fileColor} source="file" />;
  }, [item, TILE_BASE, TILE_GAP, ICON_SIZE, theme, iconRadius]);

  // Event handlers wrapped in useCallback
  const handleLongPress = useCallback(() => {
    if (!operationsAllowed) return;
    selectPath(item.path);
  }, [operationsAllowed, selectPath, item.path]);

  const handlePress = useCallback(() => {
    if (multiSelectActivated && operationsAllowed) {
      togglePath(item.path);
      return;
    }
    if (item.isFile) {
      if (operationsAllowed) {
        if (FileApi.isFileViewable(item)) {
          fileManager.openPreview(
            item,
            navigation,
            fileManager.sort,
            searchQueryRef.current,
          );
        } else {
          FileApi.openFile(item).catch(exceptionHandler.handleError);
        }
      }
    } else {
      fileManager.openDirectory(item, navigation);
    }
  }, [
    multiSelectActivated,
    operationsAllowed,
    item,
    fileManager,
    navigation,
    exceptionHandler,
    togglePath,
  ]);

  const handleToggleSelection = useCallback(() => {
    togglePath(item.path);
  }, [togglePath, item.path]);

  return (
    <View style={[styles.outerContainer, { width: TILE_BASE, height: TILE_HEIGHT }]}>
      <Pressable
        onLongPress={handleLongPress}
        onPress={handlePress}
        style={[
          styles.pressableContainer,
          {
            borderRadius: theme.radii.large,
            backgroundColor:
              multiSelectActivated && isSelected
                ? theme.selectionOverlayColor
                : 'transparent',
          },
        ]}
      >
        <View
          style={[
            styles.contentContainer,
            {
              width: TILE_BASE - TILE_GAP,
              height:
                TILE_HEIGHT -
                TILE_DESCRIPTION_HEIGHT -
                TILE_GAP,
              paddingTop: FileApi.isFileViewable(item) ? 0 : 15,
            },
          ]}
        >
          {content}
        </View>
        <View style={[styles.textContainer, { height: TILE_DESCRIPTION_HEIGHT }]}>
          <Text
            style={{ fontFamily: theme.mediumText }}
            numberOfLines={1}
            ellipsizeMode="middle"
          >
            {item.name}
          </Text>
        </View>
      </Pressable>

      {multiSelectActivated && isSelected && (
        <>
          <IconButton
            style={styles.iconButton}
            size={25}
            icon="check-circle"
            iconColor={theme.selectionColor}
            onPress={handleToggleSelection}
          />
          <View
            style={[
              styles.badgeBackground,
              {
                borderRadius: theme.radii.round,
                backgroundColor: theme.surfaceColor,
              },
            ]}
          />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  outerContainer: {
  },
  pressableContainer: {
    height: '100%',
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 1.5,
  },
  contentContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  textContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    overflow: 'hidden',
  },
  iconButton: {
    position: 'absolute',
    right: -5,
    top: -5,
    width: 25,
    height: 25,
    zIndex: 6,
  },
  badgeBackground: {
    position: 'absolute',
    right: 3.5,
    top: 3.5,
    width: 20,
    height: 20,
    zIndex: 5,
  },
});

export default React.memo(DirectoryGridItemView);

export const SkeletonGridItemView = React.memo(() => {
  const theme = useTheme();
  const { TILE_BASE, TILE_HEIGHT, TILE_DESCRIPTION_HEIGHT } = useGridColumns();
  return (
    <View
      style={{
        width: TILE_BASE - 1,
        height: TILE_HEIGHT - TILE_DESCRIPTION_HEIGHT,
        backgroundColor: theme.skeletonColor,
        opacity: 0.5,
        borderRadius: theme.radii.small,
      }}
    />
  );
});