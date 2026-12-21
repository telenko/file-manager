import React, { useState } from 'react';
import {
  Icon,
  List,
  Menu,
  ProgressBar,
  Text,
} from 'react-native-paper';
import { FileApi } from '../../../services/FileApi';
import { useFileManager } from '../../../widgets/FileManager';
import { useNavigation } from '../../../common/hooks/useNavigation';
import { TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useTheme } from '../../../theme';
import { useDispatch, useSelector } from 'react-redux';
import { FileTreeState, setSource } from '../../../store/fileTreeSlice';
import { RootState } from '../../../store';
import { useTranslation } from 'react-i18next';

const StorageSelect: React.FC<{ route: string; mode: FileTreeState['mode']; }> = ({ route, mode }) => {
  const theme = useTheme();
  const fileManager = useFileManager();
  const dispatch = useDispatch();
  const [open, setOpen] = useState(false);
  const navigator = useNavigation();
  const { width } = useWindowDimensions();
  const source = useSelector((state: RootState) => state.fileTree.source);
  const { t } = useTranslation();
  const icCopyOrMove = mode === 'copy' || mode === 'move';
  const isSearchMode = source === 'search' && !icCopyOrMove;

  const matchingRoot = isSearchMode
    ? null
    : fileManager.roots.find(r => route.includes(r.path)) ??
    fileManager.roots[0];

  return (
    <Menu
      onDismiss={() => setOpen(false)}
      contentStyle={{ backgroundColor: theme.filePathColor }}
      anchor={
        <TouchableOpacity
          style={{
            alignSelf: 'flex-start',
            borderRadius: theme.radii.large,
            flexDirection: 'row',
            backgroundColor: theme.filePathColor,
            alignItems: 'center',
            paddingVertical: 5,
            paddingHorizontal: 10,
            height: 35,
            maxWidth: width / 2,
          }}
          onPress={() => setOpen(isOpen => !isOpen)}>
          <View style={{ marginRight: 5 }}>
            <Icon
              size={20}
              source={
                isSearchMode
                  ? 'creation'
                  : matchingRoot?.isMainDeviceStorage
                    ? 'memory'
                    : 'sd'
              }
            />
          </View>
          <Text>{isSearchMode ? t('allFilesRoot') : matchingRoot?.name}</Text>
          <View style={{ marginLeft: 5 }}>
            <Icon size={15} source={'arrow-down'} />
          </View>
        </TouchableOpacity>
      }
      visible={open}>
      {!icCopyOrMove ? <List.Item
        key={'global_search'}
        left={() => (
          <View
            style={{
              paddingLeft: 10,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Icon source="creation" size={25} />
          </View>
        )}
        title={t('allFilesRoot')}
        onPress={() => {
          if (isSearchMode) {
            setOpen(false);
            return;
          }
          dispatch(setSource('search'));
          fileManager.openSearch(navigator, true);
          setOpen(false);
        }}
      /> : null}
      {fileManager.roots.map(root => {
        const isSelectedRoot = !isSearchMode && matchingRoot?.path === root.path;
        return (
          <List.Item
            key={root.path}
            left={() => (
              <View
                style={{
                  paddingLeft: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Icon
                  size={25}
                  source={root.isMainDeviceStorage ? 'memory' : 'sd'}
                />
              </View>
            )}
            title={root.name}
            onPress={() => {
              if (isSelectedRoot) {
                setOpen(false);
                return;
              }
              dispatch(setSource('storage')); // якщо потрібно скинути статус пошуку при виборі сховища
              fileManager.openDirectory(root, navigator, true);
              setOpen(false);
            }}
            description={() => {
              const percentage =
                1 - (root.freeSpace ?? 0) / (root.totalSpace ?? 0);
              const progressColor = (() => {
                if (percentage < 0.8) {
                  return theme.selectionColor;
                }
                return theme.errorColor;
              })();
              return (
                <View>
                  <Text>
                    {FileApi.formatSize(root.totalSpace! - root.freeSpace!)} /{' '}
                    {FileApi.formatSize(root.totalSpace!)}
                  </Text>
                  <View style={{ marginTop: 5 }}>
                    <ProgressBar progress={percentage} color={progressColor} />
                  </View>
                </View>
              );
            }}
          />
        );
      })}
    </Menu>
  );
};

export default StorageSelect;