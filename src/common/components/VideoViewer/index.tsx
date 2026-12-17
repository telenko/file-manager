import React, { useEffect, useState } from 'react';
import Video, { ViewType } from 'react-native-video';
import { DirItem, FileApi } from '../../../services/FileApi';
import { useWindowDimensions, View } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../../../store';
import { setVideoPreview } from '../../../store/fileDataSlice';
import { MaterialLoader } from '../MaterialLoader';

const VideoViewer: React.FC<{
  file: Partial<DirItem>;
  activeFile?: DirItem;
  onActive?: (v: boolean) => void;
}> = ({ file, activeFile }) => {
  const [preview, setPreview] = useState<string | null>('');
  const [videoSize, setVideoSize] = useState({ width: 0, height: 0 });
  const { width, height } = useWindowDimensions();
  const isCurrentViewable = activeFile?.path === file.path;
  const [paused, setPaused] = useState(true);
  const dispatch = useDispatch<AppDispatch>();
  const previewKey = `${file.path ?? ''}_0`;
  const storedPreview = useSelector(
    (state: RootState) => state.fileData.videoPreviews[previewKey],
  );

  useEffect(() => {
    if (!isCurrentViewable) {
      setPaused(true);
    }
  }, [isCurrentViewable]);

  useEffect(() => {
    if (!file.path) {
      return;
    }
    if (storedPreview) {
      setPreview(storedPreview);
    } else {
      FileApi.makeVideoPreview(file as DirItem, 0)
        .then(result => {
          setPreview(result);
          if (result) {
            dispatch(setVideoPreview({ key: previewKey, preview: result }));
          }
        })
        .catch(() => {});
    }
  }, [dispatch, file, previewKey, storedPreview]);

  const ratio = videoSize.width / videoSize.height;
  const hasRatio = ratio > 0;
  const style = {} as any;
  if (hasRatio) {
    style.aspectRatio = ratio;
  }
  if (width > height) {
    style.height = hasRatio ? '100%' : 0;
  } else {
    style.width = hasRatio ? '100%' : 0;
  }

  return (
    <View
      style={{
        flex: 1,
        width: '100%',
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
      }}>
      {!hasRatio ? <MaterialLoader size={50} speed={2} /> : null}
      <Video
        controls
        source={{
          uri: `file://${file.path}`,
          bufferConfig: {
            minBufferMs: 15000,
            maxBufferMs: 30000,
            bufferForPlaybackMs: 2500,
            bufferForPlaybackAfterRebufferMs: 5000,
          },
        }}
        style={style}
        resizeMode="contain"
        viewType={ViewType.SURFACE}
        onLoad={data => {
          const { width, height } = data.naturalSize;
          if (width && height) {
            setVideoSize({ width, height });
          }
        }}
        poster={{
          source: { uri: preview ?? undefined },
          resizeMode: 'contain',
        }}
        paused={paused}
        onPlaybackRateChange={e => {
          const isPlaying = e.playbackRate > 0;
          setPaused(!isPlaying);
        }}
      />
    </View>
  );
};

export default VideoViewer;
