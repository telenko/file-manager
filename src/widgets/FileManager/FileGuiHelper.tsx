import { DirItem, FileApi } from '../../services/FileApi';
import { StackActions, type NavigationProp } from '@react-navigation/native';
import { FileManagerNavigation } from '../../common/types/navigation';

export const getRouteMetadatas = (
  navigator: NavigationProp<FileManagerNavigation>,
): any => {
  const { routes = [], index = 0 } = navigator.getState() ?? {};
  const currentRoute = routes[index];
  return Object.fromEntries(
    Object.entries(currentRoute?.params ?? {}).filter(
      ([key]) => key !== 'route' && key !== 'scrollTo',
    ),
  );
};

export const getRouteDirectory = (
  navigator: NavigationProp<FileManagerNavigation>,
): any => {
  const { routes } = navigator.getState() ?? {};
  const lastRoute = routes?.[routes.length - 1];
  const { route } = lastRoute?.params ?? {};
  return route;
};

export const FileGuiHelper = {
  copyContent: (
    contents: DirItem[],
    navigator: NavigationProp<FileManagerNavigation>,
  ) => {
    // @ts-ignore
    navigator.push('FileTree', {
      route: FileApi.ROOT_PATH,
      mode: 'copy',
      fromRoute: contents.map(c => c.path),
      source: 'storage',
    });
  },
  moveContent: (
    contents: DirItem[],
    navigator: NavigationProp<FileManagerNavigation>,
  ) => {
    // @ts-ignore
    navigator.push('FileTree', {
      route: FileApi.ROOT_PATH,
      mode: 'move',
      fromRoute: contents.map(c => c.path),
      source: 'storage',
    });
  },
  openDirectory: (
    content: DirItem,
    navigator: NavigationProp<FileManagerNavigation>,
    replace: boolean = false,
  ) => {
    if (!content.isDirectory) {
      return;
    }
    // @ts-ignore
    navigator[replace ? 'replace' : 'push']('FileTree', {
      route: content.path,
      ...getRouteMetadatas(navigator),
      source: 'storage',
    });
  },
  showInIndex: (
    path: string,
    navigator: NavigationProp<FileManagerNavigation>,
  ) => {
    navigator.dispatch(
      StackActions.replace('FileTree', {
        route: FileApi.ROOT_PATH,
        source: 'search',
        mode: 'tree',
        scrollTo: path,
      }),
    );
  },
  openSearch: (
    navigator: NavigationProp<FileManagerNavigation>,
    replace: boolean = false,
  ) => {
    // @ts-ignore
    navigator[replace ? 'replace' : 'push']('FileTree', {
      route: FileApi.ROOT_PATH,
      source: 'search',
      mode: 'tree',
    });
  },
  openPreview: (
    content: DirItem,
    navigator: NavigationProp<FileManagerNavigation>,
    sort: 'asc' | 'desc' = 'asc',
    searchQuery = '',
  ) => {
    if (!FileApi.isFileViewable(content)) {
      return;
    }
    // @ts-ignore
    navigator.push('ImageViewer', {
      route: content.path,
      sort,
      ...getRouteMetadatas(navigator),
      searchQuery,
    });
  },
};
