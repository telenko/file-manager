import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { FileApi } from '../../services/FileApi';
import FilePathBreadCrumb from './FilePathBreadCrumb';
import { useNavigation } from '../../common/hooks/useNavigation';
import {
  NativeModules,
  View,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useFileTreeActions, useFileTreeContext } from './FileTreeContext';
import { LayoutProvider } from 'recyclerlistview';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../../store';
import {
  clearVideoPreviews,
} from '../../store/fileDataSlice';
import { useTranslation } from 'react-i18next';
import { navigateFromSelectable } from '../../common/utils/navigator';
import { useFileManager } from '../../widgets/FileManager';
import EmptyData from '../../common/components/EmptyData';
import { RefreshControl, ScrollView } from 'react-native-gesture-handler';
import ActionButton from '../../common/components/ActionButton';
import MultiSelectActions from './MultiSelectActions';
import { useBackAction } from '../../common/hooks/useBackAction';
import { useExceptionHandler } from '../../common/components/ExceptionHandler';
import DefaultFolderActions from '../../widgets/FileManager/actions/DefaultFolderActions';
import StorageSelect from './StorageSelect';
import SelectorAction from './SelectorAction';
import {
  useGridColumns,
} from '../../common/utils/layout';
import {
  SEARCH_INDEX_PATH,
  useStoreLatestFolder,
} from '../../widgets/FileManager/settings';
import { useFocusEffect } from '@react-navigation/native';
import { ItemWithSkeleton } from './ItemWithSkeleton';
import FileTreeList from './FileTreeList';
import { useScrollIndicatorState } from '../../common/components/ScrollIndicator/ScrollIndicatorProvider';
import { FileTreeState } from '../../store/fileTreeSlice';
import {
  useDataListProvider,
  useDataManager,
} from './DataManager/useDataManager';
import { DebouncedSearchbar } from './DebouncedSearchbar';
import { isGroupHeaderItem, type LayoutItem } from './DataManager/LayoutItem';
import { HeaderItem } from './HeaderItem';
import type { FileTreeListRef } from './FileTreeList';
import { SearchQueryProvider, useSearchQuery } from './SearchQueryContext';
import { useScrollToIndexEffect } from './useScrollToIndex';
import { LoadingOverlay } from '../../common/components/LoadingOverlay';
import { useTheme } from '../../theme';
import { MaterialLoader } from '../../common/components/MaterialLoader';

export type FileScreenProps = {
  route: {
    params: {
      route: string;
      scrollTo?: string;
      source?: FileTreeState['source'];
      mode?: FileTreeState['mode'];
      fromRoute?: string[];
    };
  };
};

const FileScreenContent: React.FC<FileScreenProps> = stackRoute => {
  const {
    route: {
      params: { route: routeWithQuery, ...routeMetadatas },
    },
  } = stackRoute;
  const route = routeWithQuery;
  const theme = useTheme();
  const targetScrollPath = routeMetadatas.scrollTo;
  const { width: SCREEN_WIDTH } = useWindowDimensions();
  const { TILE_BASE, TILE_HEIGHT } = useGridColumns();
  const scrollIndicator = useScrollIndicatorState();
  const navigator = useNavigation();
  const { t } = useTranslation();

  const dispatch = useDispatch<AppDispatch>();
  const { selectedPaths } = useFileTreeContext();
  const reduxSource = useSelector((state: RootState) => state.fileTree.source);
  const { searchQuery } = useSearchQuery();
  const source = routeMetadatas.source || reduxSource;
  const isIndex = source === 'search' && !searchQuery?.trim();
  const { setSelectedPaths, setFileTree } = useFileTreeActions();
  const [copyInProgress, setCopyInProgress] = useState<boolean>(false);
  const [moveInProgress, setMoveInProgress] = useState<boolean>(false);

  const scrolledFileRef = useRef<string | undefined>(targetScrollPath);
  const fileManager = useFileManager();
  const isMultiSelectActivated = selectedPaths.length > 0;
  const isStorageLevel = fileManager.roots.map(r => r.path).includes(route);
  const { saveLatestFolder } = useStoreLatestFolder();
  const fileTreeListRef = useRef<FileTreeListRef>(null);

  const layoutItemsRef = useRef([] as LayoutItem[]);

  const { handleLoadComplete: handleScrollToIndexLoadComplete, hasScrolledToTarget } = useScrollToIndexEffect({
    scrollTo: targetScrollPath,
    route: { ...routeMetadatas, route, source },
    listRef: fileTreeListRef,
    layoutItemsRef,
  });

  const dataManager = useDataManager({
    route,
    mode: routeMetadatas.mode || 'tree',
    source,
    searchQuery,
    onComplete: handleScrollToIndexLoadComplete,
  });

  const dataProvider = useDataListProvider(dataManager);
  layoutItemsRef.current = dataManager.layoutItems;

  const { dirItems, layoutItems } = dataManager;
  const [isRefreshing, setIsRefreshing] = useState(false);
  const refreshList = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await (dataManager.refresh ?? dataManager.load)();
    } finally {
      setIsRefreshing(false);
    }
  }, [dataManager.load, dataManager.refresh]);
  const isOperational = ['copy', 'move'].includes(routeMetadatas.mode || '');
  const showScrollOverlay = Boolean(targetScrollPath) && !hasScrolledToTarget;

  useEffect(() => {
    let title = '';
    if (isMultiSelectActivated) {
      title = t('selectedNItems', { n: selectedPaths.length });
    } else {
      switch (routeMetadatas.mode) {
        case 'copy': {
          title = t('copyInto');
          break;
        }
        case 'move': {
          title = t('moveInto');
          break;
        }
        default: {
          title = '';
          break;
        }
      }
    }
    navigator.setOptions({
      headerTitle: title,
      headerLeft:
        isStorageLevel && !isMultiSelectActivated && !isOperational
          ? () => <StorageSelect route={route ?? ''} />
          : undefined,
      headerRight: () =>
        fileManager.longOperation ? (
          <View style={{ marginRight: 10 }}>
            <MaterialLoader speed={2} size={30} />
          </View>
        ) : isMultiSelectActivated ? (
          <SelectorAction
            dirItems={dirItems}
            navigation={navigator}
            selectedPaths={selectedPaths}
            setSelectedPaths={setSelectedPathsExternal}
          />
        ) : (
          <DefaultFolderActions
            folderHasFiles={dataManager.hasFiles}
            isOperational={isOperational}
            source={source}
          />
        ),
    });
  }, [
    routeMetadatas.mode,
    navigator,
    selectedPaths,
    dirItems,
    fileManager.longOperation,
    isStorageLevel,
  ]);

  const setSelectedPathsExternal = useCallback(
    (v: string[]) => {
      setSelectedPaths(v);
    },
    [setSelectedPaths],
  );

  useEffect(() => {
    if (fileManager.reloadRequired) {
      dataManager.load();
      fileManager.setReloadRequired(false);
      setSelectedPaths([]);
    }
  }, [fileManager.reloadRequired]);

  // Primary effect of loading data and prepare actions
  useEffect(() => {
    const preferCache = !!scrolledFileRef.current; // if route requires scroll to specific file, prefer cache to avoid flickering
    setSelectedPaths([]);
    dataManager.load(preferCache);
    dispatch(clearVideoPreviews());
    return () => {
      setSelectedPaths([]);
    };
  }, [route, dataManager.load, dispatch, setSelectedPaths]);

  useFocusEffect(
    useCallback(() => {
      setFileTree(route ?? FileApi.ROOT_PATH, routeMetadatas.mode ?? 'tree');
      if (route && !isOperational) {
        saveLatestFolder(source === 'search' ? SEARCH_INDEX_PATH : route);
      }
    }, [
      route,
      routeMetadatas.mode,
      source,
      isOperational,
      saveLatestFolder,
      setFileTree,
    ]),
  );

  const backHandle = useCallback(() => {
    if (selectedPaths.length > 0) {
      setSelectedPaths([]);
      return true;
    }
    return false;
  }, [selectedPaths]);
  useBackAction(backHandle);

  const exceptionHandler = useExceptionHandler();

  const layoutProvider = useMemo(
    () =>
      new LayoutProvider(
        index => (isGroupHeaderItem(layoutItemsRef.current[index]) ? index === 0 ? 3 : 2 : 1),
        (type, dim) => {
          if (type === 2 || type === 3) {
            dim.width = SCREEN_WIDTH;
            dim.height = type === 2 ? 50 : 30;
            return;
          }

          if (fileManager.layout === 'list') {
            dim.width = SCREEN_WIDTH;
            dim.height = theme.layout.LIST_HEIGHT;
          } else {
            dim.width = TILE_BASE;
            dim.height = TILE_HEIGHT;
          }
        },
      ),
    [SCREEN_WIDTH, fileManager.layout, theme],
  );

  const listStyle = useMemo(() => {
    // for storage tree let's reduce top space since there is no searchbar
    if (routeMetadatas.source === 'storage') {
      return {
        marginTop: -10,
      }
    }
  }, [fileManager.layout, routeMetadatas.source]);

  const rowRenderer = useCallback(
    (type: string | number, item: LayoutItem) => {
      if (isGroupHeaderItem(item)) {
        return <HeaderItem {...item} />;
      }

      return (
        <ItemWithSkeleton
          key={item.path}
          item={item}
          layout={fileManager.layout}
          isUserDragging={scrollIndicator.isUserDragging}
        />
      );
    },
    [fileManager.layout],
  );

  const isMoveFolderToSame = () => {
    return !!routeMetadatas.fromRoute?.some(fromRoute => {
      const fromRouteTokens = fromRoute.split('/');
      fromRouteTokens.pop();
      const fromRouteFolder = fromRouteTokens.join('/');
      return fromRouteFolder === route;
    });
  };

  const timestamps = useMemo(
    () =>
      layoutItems.map(item =>
        isGroupHeaderItem(item)
          ? item.dateTimeMs
          : item.isFile
            ? item.mtimeMs
            : undefined,
      ),
    [layoutItems],
  );

  const verifyVisibleFiles = useCallback((paths: string[]) => {
    NativeModules.FileIndexer.verifyFilesExist(paths).catch((error: unknown) => {
      console.error('Failed to verify visible indexed files', error);
    });
  }, []);

  const hasSomeActions = routeMetadatas.mode === 'copy' || routeMetadatas.mode === 'move' || isMultiSelectActivated;
  const needDiscoverNavigationBar = !hasSomeActions && routeMetadatas.source === 'search';

  return (
    <View style={styles.root}>
      <View style={styles.container}>
        {source === 'search' ? (
          <View style={styles.searchContainer}>
            <DebouncedSearchbar
              style={[
                styles.searchBar,
                {
                  backgroundColor: theme.searchBarColor,
                  borderRadius: theme.radii.medium,
                },
              ]}
              inputStyle={styles.searchInput}
              iconColor={theme.selectionColor}
              placeholderTextColor={theme.placeholderColor}
            />
          </View>
        ) : (
          <>
            {!isStorageLevel ? (
              <View style={styles.breadCrumbsContainer}>
                <FilePathBreadCrumb />
              </View>
            ) : null}
            {isOperational && isStorageLevel ? (
              <View style={{ marginLeft: 10 }}>
                <StorageSelect route={route || ''} />
              </View>
            ) : null}
          </>
        )}

        <View
          style={{
            flexDirection: 'row',
            width: '100%',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 5,
          }}></View>
        {layoutItems.length === 0 ? (
          <ScrollView
            contentContainerStyle={{
              flex: 1,
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
            }}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing || dataManager.isLoading}
                onRefresh={refreshList}
              />
            }>
            {dataManager.loadingDone ? (
              <EmptyData message={t('noDataHere')} />
            ) : null}
          </ScrollView>
        ) : (
          <FileTreeList
            ref={fileTreeListRef}
            scrollKey={`${route}:${source}:${isIndex ? 'index' : 'search'}`}
            dataProvider={dataProvider}
            layoutProvider={layoutProvider}
            rowRenderer={rowRenderer}
            isRefreshing={isRefreshing}
            listStyle={listStyle}
            isLoading={dataManager.isLoading}
            onRefresh={refreshList}
            timestamps={timestamps}
            scrollIndicator={scrollIndicator}
            loadNext={dataManager.loadNext}
            verifyVisibleFiles={verifyVisibleFiles}
          />
        )}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingLeft: 20,
            paddingRight: 20,
          }}>
          {needDiscoverNavigationBar ? <>
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <ActionButton icon="view-grid"
                onPress={() => {}}
                text={t('files')}
                disabled={false} />
            </View>
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <ActionButton icon="creation"
                text={t('discover')}
                disabled={true} />
            </View>


          </> : null}
          {routeMetadatas.mode === 'copy' ? (
            <ActionButton
              icon="content-copy"
              text={t('copyHere')}
              loading={copyInProgress}
              disabled={!routeMetadatas.fromRoute || !route || copyInProgress}
              onPress={async () => {
                setCopyInProgress(true);
                try {
                  const promise = fileManager.performCopyContent(
                    routeMetadatas.fromRoute!,
                    route,
                    true,
                  );
                  navigateFromSelectable(navigator);
                  await promise;
                  fileManager.setReloadRequired(true);
                } catch (e: any) {
                  exceptionHandler.handleError(e);
                } finally {
                  setCopyInProgress(false);
                }
              }}
            />
          ) : null}
          {routeMetadatas.mode === 'move' ? (
            <ActionButton
              icon="file-move-outline"
              text={t('moveHere')}
              loading={moveInProgress}
              style={styles.actionButton}
              disabled={
                !routeMetadatas.fromRoute ||
                !route ||
                moveInProgress ||
                isMoveFolderToSame()
              }
              onPress={async () => {
                setMoveInProgress(true);
                try {
                  const promise = fileManager.performMoveContent(
                    routeMetadatas.fromRoute!,
                    route,
                    true,
                  );
                  navigateFromSelectable(navigator);
                  await promise;
                  fileManager.setReloadRequired(true);
                } catch (e: any) {
                  exceptionHandler.handleError(e);
                } finally {
                  setMoveInProgress(false);
                }
              }}
            />
          ) : null}
          {routeMetadatas.mode === 'copy' || routeMetadatas.mode === 'move' ? (
            <ActionButton
              icon="close"
              text={t('cancel')}
              onPress={() => {
                navigateFromSelectable(navigator);
              }}
            />
          ) : null}
        </View>
        {isMultiSelectActivated ? (
          <MultiSelectActions
            dirItems={dirItems}
            navigation={navigator}
            selectedPaths={selectedPaths}
            setSelectedPaths={setSelectedPaths}
            searchQuery={searchQuery}
            source={source}
            route={route}
          />
        ) : null}
      </View>

      {showScrollOverlay ? (
        <LoadingOverlay />
      ) : null}
    </View>
  );
};

const FileScreen: React.FC<FileScreenProps> = props => (
  <SearchQueryProvider>
    <FileScreenContent {...props} />
  </SearchQueryProvider>
);

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
  },
  container: {
    flexDirection: 'column',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 0,
    position: 'relative',
    flex: 1,
  },
  breadCrumbsContainer: {
    marginBottom: 10,
    marginHorizontal: 10,
  },
  actionButtonContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButton: {
    marginBottom: -5,
  },
  groupHeader: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  groupHeaderText: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 15,
  },
  searchContainer: {
    // flex: 1,
    marginTop: -10,
    marginBottom: -5,
    paddingBottom: 5,
    marginHorizontal: 10,
    justifyContent: 'center',
  },
  searchBar: {
    elevation: 0, // Прибираємо стандартну тінь Android для більш плоского та сучасного вигляду
    height: 40,
  },
  searchInput: {
    fontSize: 14,
    minHeight: 0, // Допомагає вирівняти текст по вертикалі у React Native Paper
  },
});

export default FileScreen;