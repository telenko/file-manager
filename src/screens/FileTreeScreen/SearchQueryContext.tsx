import React, {
  createContext,
  type Dispatch,
  type PropsWithChildren,
  type RefObject,
  type SetStateAction,
  useContext,
  useRef,
  useState,
} from 'react';

type SearchQueryContextValue = {
  searchQuery: string;
  setSearchQuery: Dispatch<SetStateAction<string>>;
};

const SearchQueryContext = createContext<SearchQueryContextValue | undefined>(
  undefined,
);
const SearchQueryRefContext = createContext<RefObject<string> | undefined>(
  undefined,
);

export const SearchQueryProvider: React.FC<PropsWithChildren> = ({
  children,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const searchQueryRef = useRef(searchQuery);
  searchQueryRef.current = searchQuery;

  return (
    <SearchQueryRefContext.Provider value={searchQueryRef}>
      <SearchQueryContext.Provider value={{ searchQuery, setSearchQuery }}>
        {children}
      </SearchQueryContext.Provider>
    </SearchQueryRefContext.Provider>
  );
};

export const useSearchQuery = (): SearchQueryContextValue => {
  const context = useContext(SearchQueryContext);
  if (!context) {
    throw new Error('useSearchQuery must be used within SearchQueryProvider');
  }
  return context;
};

export const useSearchQueryRef = (): RefObject<string> => {
  const context = useContext(SearchQueryRefContext);
  if (!context) {
    throw new Error(
      'useSearchQueryRef must be used within SearchQueryProvider',
    );
  }
  return context;
};
