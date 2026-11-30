import React from 'react';
import { act, create } from 'react-test-renderer';
import {
  SearchQueryProvider,
  useSearchQueryRef,
  useSearchQuery,
} from './SearchQueryContext';

type SearchQueryValue = ReturnType<typeof useSearchQuery>;

const QueryProbe: React.FC<{
  capture: (value: SearchQueryValue) => void;
  captureRef: (value: ReturnType<typeof useSearchQueryRef>) => void;
}> = ({ capture, captureRef }) => {
  capture(useSearchQuery());
  captureRef(useSearchQueryRef());
  return null;
};

describe('SearchQueryProvider', () => {
  it('keeps queries isolated between screen instances', () => {
    let firstScreen!: SearchQueryValue;
    let secondScreen!: SearchQueryValue;
    let firstScreenRef!: ReturnType<typeof useSearchQueryRef>;
    let secondScreenRef!: ReturnType<typeof useSearchQueryRef>;
    let renderer: ReturnType<typeof create>;

    act(() => {
      renderer = create(
        <>
          <SearchQueryProvider>
            <QueryProbe
              capture={value => (firstScreen = value)}
              captureRef={value => (firstScreenRef = value)}
            />
          </SearchQueryProvider>
          <SearchQueryProvider>
            <QueryProbe
              capture={value => (secondScreen = value)}
              captureRef={value => (secondScreenRef = value)}
            />
          </SearchQueryProvider>
        </>,
      );
    });

    act(() => {
      firstScreen.setSearchQuery('holiday');
    });

    expect(firstScreen.searchQuery).toBe('holiday');
    expect(secondScreen.searchQuery).toBe('');
    expect(firstScreenRef).not.toBe(secondScreenRef);
    expect(firstScreenRef.current).toBe('holiday');
    expect(secondScreenRef.current).toBe('');

    act(() => {
      renderer.unmount();
    });
  });
});
