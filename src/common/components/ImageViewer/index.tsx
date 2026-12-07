import React from 'react';
import { DirItem } from '../../../services/FileApi';
import { StyleSheet, View } from 'react-native';
import { ImageZoom } from './ImageZoom';
import GifViewer from './GifViewer';
import { useTheme } from '../../../theme';
export { ImageZoom } from './ImageZoom';
export { ZOOM_TYPE } from './ImageZoomTypes';
export type { ImageZoomProps, ZoomType } from './ImageZoomTypes';

const ImageViewer: React.FC<{
  file: Partial<DirItem>;
  onZoomChange?: (scale: number) => void;
}> = ({ file, onZoomChange }) => {
  const theme = useTheme();
  if (file.path?.toLowerCase().endsWith('.gif')) {
    return <GifViewer file={file} />;
  }

  return (
    <View style={{ width: '100%', height: '100%', flexDirection: 'column', backgroundColor: theme.backgroundColor }}>
      <ImageZoom
        uri={`file://${file.path}`}
        minScale={0.5}
        maxScale={12}
        doubleTapScale={3}
        // isSingleTapEnabled
        isDoubleTapEnabled
        isPanEnabled
        onZoomChange={onZoomChange}
        style={[styles.image, { width: '100%', height: '100%' }]}
        resizeMode="contain"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  image: {
    flex: 1,
  },
});

export default ImageViewer;
