import React, { useEffect, useMemo, useState } from 'react';
import {
  Dimensions,
  Pressable,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { DirItem, FileApi } from '../../services/FileApi';
import Gallery from '../../common/components/Gallery';
import ImageViewer from '../../common/components/ImageViewer';
import { useNavigation } from '../../common/hooks/useNavigation';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFileManager } from '../../widgets/FileManager';
import VideoViewer from '../../common/components/VideoViewer';
import ActionButton from '../../common/components/ActionButton';
import AppHeader from '../../common/components/AppHeader';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../../theme';
import { usePreviewableContextFiles } from './usePreviewableContextFiles';
import { FileManagerPath } from '../../common/types/navigation';

export type ImageViewerScreenProps = {
  route: {
    params: FileManagerPath;
  };
};

const ItemPreview: React.FC<{
  file: Partial<DirItem>;
  onZoomChange?: (scale: number) => void;
  activeFile?: DirItem;
}> = props => {
  // @ts-ignore
  if (FileApi.isFileVideo(props.file)) {
    const { onZoomChange, ...videoProps } = props;
    return <VideoViewer {...videoProps} />;
  }
  return <ImageViewer {...props} />;
};

const ImagePreviewScreen: React.FC<ImageViewerScreenProps> = ({
  route: {
    params: { route, sort, searchQuery, source },
  },
}) => {
  const theme = useTheme();
  if (!route) {
    return null;
  }
  const navigation = useNavigation();
  const [zooming, setZooming] = useState(false);
  const [file, setFile] = useState<DirItem | null>(null);

  // Використовуємо наш новий хук
  const { imagesInFolderSorted, parentPath } = usePreviewableContextFiles(
    {
      route,
      sort,
      searchQuery,
      source
    }
  );

  const { width, height } = useWindowDimensions();
  const [isLandscape, setIsLandscape] = useState(width > height);

  useEffect(() => {
    const sub = Dimensions.addEventListener('change', ({ window }) => {
      setIsLandscape(window.width > window.height);
    });
    return () => sub?.remove();
  }, []);

  const [showActions, setShowActions] = useState(true);
  useEffect(() => {
    setShowActions(!isLandscape);
  }, [isLandscape]);

  useEffect(() => {
    navigation.setOptions({
      header: (props: any) => (
        <Animated.View style={[{ flex: 1 }, animatedHeaderStyle]}>
          <AppHeader
            {...props}
            style={[
              isLandscape
                ? [
                    styles.headerAbsolute,
                    { backgroundColor: theme.imageOverlayColor },
                  ]
                : null,
            ]}
            headerBackColor={isLandscape ? theme.negativeColor : undefined}
          />
        </Animated.View>
      ),
      headerTitleStyle: isLandscape ? { color: theme.negativeColor } : {},
    });
  }, [showActions, isLandscape, theme]);

  useEffect(() => {
    return () => {
      navigation.setOptions({
        header: (props: any) => <AppHeader {...props} />,
        headerTitleStyle: null,
      });
    };
  }, []);

  const { t } = useTranslation();
  const fileManager = useFileManager();
  const opacity = useSharedValue(1);

  useEffect(() => {
    opacity.value = withTiming(showActions ? 1 : 0, { duration: 200 });
  }, [showActions]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      {
        translateY: withTiming(showActions ? 0 : isLandscape ? 80 : 50, {
          duration: 250,
        }),
      },
    ],
  }));

  const animatedHeaderStyle = useAnimatedStyle(() => {
    const translateY = withTiming(showActions ? 0 : -80, { duration: 250 });

    return {
      opacity: withTiming(showActions ? 1 : 0, { duration: 250 }),
      transform: [{ translateY }],
    };
  });

  // Завантаження метаданих поточного файлу та читання папки, якщо її немає в стейті
  useEffect(() => {
    (async () => {
      FileApi.getMetadata(route).then(setFile);
    })();
  }, [route, parentPath, sort]);

  useEffect(() => {
    const timeLocalized = file?.mtimeMs
      ? `${file?.mtimeMs ? new Date(file.mtimeMs).toLocaleDateString() : ''} ${file?.mtimeMs
        ? new Date(file.mtimeMs)
          .toLocaleTimeString([], { hour12: false })
          .replace(/^(\d{1}):/, '0$1:')
        : ''
      }`
      : '';
    navigation.setOptions({
      headerTitle: timeLocalized,
    });
  }, [file, navigation]);

  const imagesCarousel = useMemo<DirItem[]>(() => {
    if (!imagesInFolderSorted || imagesInFolderSorted.length === 0) {
      if (!file) {
        return [];
      }
      return [file];
    }
    return imagesInFolderSorted;
  }, [file, imagesInFolderSorted]);

  const actions = [
    {
      text: t('share'),
      icon: 'share-outline',
      onPress: () => {
        if (!file) return;
        FileApi.shareFile([file]);
      },
    },
    {
      text: t('delete'),
      icon: 'delete-outline',
      onPress: () => {
        if (!file) return;
        fileManager.deleteContent([file]).then(isDone => {
          if (isDone) {
            fileManager.setReloadRequired(true);
            navigation.goBack();
          }
        });
      },
    },
    {
      text: t('copy'),
      icon: 'content-copy',
      onPress: () => {
        if (!file) return;
        fileManager.copyContent([file], navigation);
      },
    },
    {
      text: t('move'),
      icon: 'file-move-outline',
      onPress: () => {
        if (!file) return;
        fileManager.moveContent([file], navigation);
      },
    },
    {
      text: t('details'),
      icon: 'information-outline',
      onPress: () => {
        if (!file) return;
        fileManager.showFileDetails(file);
      },
    },
  ];

  return (
    <SafeAreaView style={[styles.container, { flex: 1 }]}>
      <Pressable
        style={{ flex: 1 }}
        onPress={() => {
          if (isLandscape) {
            setShowActions(p => !p);
          }
        }}>
        {imagesCarousel.length > 0 ? (
          <Gallery
            key={route}
            items={imagesCarousel}
            getItemKey={it => it.path}
            renderItem={image => (
              <ItemPreview
                file={image}
                activeFile={file ?? undefined}
                onZoomChange={scale => setZooming(scale > 1.05)}
              />
            )}
            selectedItemKey={route}
            onItemOpen={setFile}
            disableScrolling={zooming}
          />
        ) : (
          <ItemPreview
            onZoomChange={scale => setZooming(scale > 1.05)}
            file={{
              path: route,
            }}
          />
        )}
      </Pressable>
      {showActions ? (
        <Animated.View
          style={[
            styles.overlayStatic,
            isLandscape
              ? [styles.overlayAbsolute, { backgroundColor: theme.imageOverlayColor }]
              : {},
            animatedStyle,
          ]}>
          {actions.map(action => {
            return (
              <ActionButton
                key={action.text}
                icon={action.icon}
                onPress={action.onPress}
                text={action.text}
                iconColor={isLandscape ? theme.negativeColor : undefined}
                textStyle={
                  isLandscape ? { color: theme.negativeColor } : undefined
                }
              />
            );
          })}
        </Animated.View>
      ) : null}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  overlayStatic: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    height: 55,
  },
  overlayAbsolute: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  headerAbsolute: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});

export default ImagePreviewScreen;
