import { FileScreenProps } from '../../screens/FileTreeScreen';
import { ImageViewerScreenProps } from '../../screens/ImagePreviewScreen';
import { FileTreeState } from '../../store/fileTreeSlice';

export type FileManagerNavigation = {
  FileTree: FileScreenProps;
  ImageViewer: ImageViewerScreenProps;
};

export type FileManagerPath = {
  route: string;
  source: FileTreeState['source'];
  searchQuery?: string;
  sort?: 'asc' | 'desc';
};