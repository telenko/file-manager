jest.mock('@react-navigation/native', () => ({
  StackActions: {
    push: (name: string, params: object) => ({
      type: 'PUSH',
      payload: { name, params },
    }),
  },
}));
jest.mock('../../services/FileApi', () => ({
  FileApi: { ROOT_PATH: '/root' },
}));

import { StackActions, type NavigationProp } from '@react-navigation/native';
import { FileManagerNavigation } from '../../common/types/navigation';
import { FileGuiHelper } from './FileGuiHelper';

describe('FileGuiHelper.showInIndex', () => {
  it('pushes an empty index screen with a target file', () => {
    const path = '/storage/photos/photo.jpg';
    const dispatch = jest.fn();
    const navigation = {
      dispatch,
    } as unknown as NavigationProp<FileManagerNavigation>;

    FileGuiHelper.showInIndex(path, navigation);

    expect(dispatch).toHaveBeenCalledWith(
      StackActions.push('FileTree', {
        route: '/root',
        source: 'search',
        mode: 'tree',
        scrollTo: path,
      }),
    );
  });
});
