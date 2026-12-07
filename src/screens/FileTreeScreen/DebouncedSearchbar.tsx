import React, { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Badge,
  Button,
  Chip,
  Dialog,
  IconButton,
  Portal,
  Searchbar,
  Text,
} from 'react-native-paper';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { AppDispatch, RootState } from '../../store';
import {
  MediaType,
  setSelectedMediaTypes,
} from '../../store/fileTreeSlice';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme';
import { useSearchQuery } from './SearchQueryContext';

interface DebouncedSearchbarProps {
  placeholder?: string;
  style?: any;
  inputStyle?: any;
  iconColor?: string;
  placeholderTextColor?: string;
}

const MEDIA_TYPES_STORAGE_KEY = '__selected_media_types__';
const MEDIA_TYPE_VALUES: MediaType[] = [
  'IMAGE',
  'VIDEO',
  'MUSIC',
  'TEXT',
  'OTHER',
];
const MEDIA_TYPE_VALUE_SET: ReadonlySet<string> = new Set(MEDIA_TYPE_VALUES);

const filterMediaTypes: {
  labelKey: string;
  icon: string;
  value: MediaType;
}[] = [
  { labelKey: 'mediaTypeImages', icon: 'image-outline', value: 'IMAGE' },
  { labelKey: 'mediaTypeVideos', icon: 'movie-outline', value: 'VIDEO' },
  { labelKey: 'mediaTypeMusic', icon: 'music-note', value: 'MUSIC' },
  {
    labelKey: 'mediaTypeText',
    icon: 'file-document-outline',
    value: 'TEXT',
  },
  { labelKey: 'mediaTypeOther', icon: 'file-outline', value: 'OTHER' },
];

export const DebouncedSearchbar: React.FC<DebouncedSearchbarProps> = ({
  placeholder = 'Search files...',
  style,
  inputStyle,
  iconColor,
  placeholderTextColor,
}) => {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const dispatch = useDispatch<AppDispatch>();
  const { t } = useTranslation();
  const { searchQuery, setSearchQuery } = useSearchQuery();
  const selectedMediaTypes = useSelector(
    (state: RootState) => state.fileTree.selectedMediaTypes || [],
  );
  const [mediaFilterOpened, setMediaFilterOpened] = useState(false);
  const [mediaTypesStorageReady, setMediaTypesStorageReady] = useState(false);
  const [draftMediaTypes, setDraftMediaTypes] = useState<MediaType[]>([]);
  const selectedMediaTypeCount = filterMediaTypes.filter(item =>
    selectedMediaTypes.includes(item.value),
  ).length;

  useEffect(() => {
    let isMounted = true;

    const loadMediaTypes = async () => {
      try {
        const storedValue = await AsyncStorage.getItem(
          MEDIA_TYPES_STORAGE_KEY,
        );
        if (!isMounted) {
          return;
        }

        if (storedValue !== null) {
          const parsedValue: unknown = JSON.parse(storedValue);
          if (!Array.isArray(parsedValue)) {
            throw new Error('Stored media filters must be an array');
          }
          const storedMediaTypes = parsedValue.filter(
            (value): value is MediaType =>
              typeof value === 'string' && MEDIA_TYPE_VALUE_SET.has(value),
          );
          dispatch(setSelectedMediaTypes(storedMediaTypes));
        }
      } catch (error) {
        console.error('Failed to load media type filters', error);
      } finally {
        if (isMounted) {
          setMediaTypesStorageReady(true);
        }
      }
    };

    void loadMediaTypes();
    return () => {
      isMounted = false;
    };
  }, [dispatch]);

  useEffect(() => {
    if (!mediaTypesStorageReady) {
      return;
    }

    AsyncStorage.setItem(
      MEDIA_TYPES_STORAGE_KEY,
      JSON.stringify(selectedMediaTypes),
    ).catch(error => {
      console.error('Failed to save media type filters', error);
    });
  }, [mediaTypesStorageReady, selectedMediaTypes]);

  const clearSearchQuery = () => {
    setSearchQuery('');
  };

  const openMediaFilter = () => {
    setDraftMediaTypes([...selectedMediaTypes]);
    setMediaFilterOpened(true);
  };

  const toggleDraftMediaType = (mediaType: MediaType) => {
    setDraftMediaTypes(current =>
      current.includes(mediaType)
        ? current.filter(type => type !== mediaType)
        : [...current, mediaType],
    );
  };

  const applyMediaFilter = () => {
    dispatch(setSelectedMediaTypes(draftMediaTypes));
    setMediaFilterOpened(false);
  };

  return (
    <>
      <Searchbar
        placeholder={placeholder}
        value={searchQuery}
        onChangeText={setSearchQuery}
        style={style}
        inputStyle={inputStyle}
        iconColor={iconColor ?? theme.selectionColor}
        placeholderTextColor={placeholderTextColor ?? theme.placeholderColor}
        mode="bar"
        right={() => (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {searchQuery.length > 0 && (
              <IconButton
                icon="close"
                size={20}
                accessibilityLabel={t('clearSearch')}
                onPress={clearSearchQuery}
              />
            )}
            <View style={styles.filterAnchor}>
              <IconButton
                icon="filter"
                size={20}
                disabled={!mediaTypesStorageReady}
                onPress={openMediaFilter}
              />
              {selectedMediaTypeCount < filterMediaTypes.length && (
                <View
                  pointerEvents="none"
                  style={styles.filterBadgeContainer}>
                  <Badge style={styles.filterBadge}>
                    {selectedMediaTypeCount}
                  </Badge>
                </View>
              )}
            </View>
          </View>
        )}
      />
      <Portal>
        <Dialog
          visible={mediaFilterOpened}
          onDismiss={() => setMediaFilterOpened(false)}
          style={styles.dialog}>
          <View style={styles.dialogHeader}>
            <View style={styles.dialogHeading}>
              <Text variant="titleLarge" style={styles.dialogTitle}>
                {t('mediaFilterTitle')}
              </Text>
              <Text variant="bodyMedium" style={styles.dialogDescription}>
                {t('mediaFilterDescription')}
              </Text>
            </View>
            <Button
              compact
              onPress={() => setDraftMediaTypes([])}
              textColor={theme.selectionColor}>
              {t('mediaFilterReset')}
            </Button>
          </View>
          <Dialog.Content>
            <ScrollView
              style={styles.chipScroll}
              contentContainerStyle={styles.chipContainer}
              showsVerticalScrollIndicator={false}>
              <Chip
                mode="outlined"
                icon={
                  draftMediaTypes.length === filterMediaTypes.length
                    ? 'check'
                    : 'select-all'
                }
                selected={draftMediaTypes.length === filterMediaTypes.length}
                style={[
                  styles.filterChip,
                  draftMediaTypes.length === filterMediaTypes.length &&
                    styles.selectedFilterChip,
                ]}
                onPress={() => setDraftMediaTypes([...MEDIA_TYPE_VALUES])}>
                {t('mediaFilterAllFiles')}
              </Chip>
              {filterMediaTypes.map(item => {
                const isSelected = draftMediaTypes.includes(item.value);
                return (
                  <Chip
                    key={item.value}
                    mode="outlined"
                    icon={isSelected ? 'check' : item.icon}
                    selected={isSelected}
                    style={[
                      styles.filterChip,
                      isSelected && styles.selectedFilterChip,
                    ]}
                    onPress={() => toggleDraftMediaType(item.value)}>
                    {t(item.labelKey)}
                  </Chip>
                );
              })}
            </ScrollView>
            <View style={styles.selectionSummary}>
              <IconButton
                icon="information-outline"
                size={20}
                iconColor={theme.selectionColor}
                style={styles.summaryIcon}
              />
              <Text variant="bodyMedium" style={styles.summaryText}>
                {t('mediaFilterSelectionSummary', {
                  selected: draftMediaTypes.length,
                  total: filterMediaTypes.length,
                })}
              </Text>
            </View>
          </Dialog.Content>
          <Dialog.Actions style={styles.dialogActions}>
            <Button onPress={() => setMediaFilterOpened(false)}>
              {t('cancel')}
            </Button>
            <Button
              mode="contained"
              buttonColor={theme.selectionColor}
              onPress={applyMediaFilter}>
              {t('mediaFilterApply')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </>
  );
};

const createStyles = (theme: ReturnType<typeof useTheme>) => StyleSheet.create({
  dialog: {
    backgroundColor: theme.filterDialogColor,
    borderRadius: theme.radii.pill,
    marginHorizontal: 20,
  },
  dialogHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 8,
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  dialogHeading: {
    flex: 1,
  },
  dialogTitle: {
    color: theme.textColor,
    fontWeight: '700',
  },
  dialogDescription: {
    color: theme.secondaryTextColor,
    marginTop: 4,
  },
  chipScroll: {
    maxHeight: 300,
  },
  chipContainer: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingVertical: 4,
  },
  filterChip: {
    marginBottom: 8,
    marginRight: 8,
  },
  selectedFilterChip: {
    backgroundColor: theme.selectedSurfaceColor,
    borderColor: theme.selectionColor,
  },
  selectionSummary: {
    alignItems: 'center',
    backgroundColor: theme.surfaceVariantColor,
    borderRadius: theme.radii.xxlarge,
    flexDirection: 'row',
    marginTop: 12,
    paddingHorizontal: 8,
  },
  summaryIcon: {
    margin: 0,
  },
  summaryText: {
    color: theme.subtleTextColor,
    flex: 1,
  },
  dialogActions: {
    borderTopColor: theme.outlineColor,
    borderTopWidth: StyleSheet.hairlineWidth,
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  filterAnchor: {
    position: 'relative',
    marginLeft: -15,
  },
  filterBadgeContainer: {
    position: 'absolute',
    right: 4,
    top: 4,
    zIndex: 1,
  },
  filterBadge: {
    backgroundColor: theme.selectionColor,
    color: theme.negativeColor,
  },
});
