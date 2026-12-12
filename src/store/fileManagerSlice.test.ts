import fileManagerReducer, {
  queueDeleteConfirmation,
  removeDeleteConfirmation,
} from './fileManagerSlice';

describe('delete confirmation queue', () => {
  it('queues requests in order and removes the resolved request', () => {
    const initialState = fileManagerReducer(undefined, { type: 'init' });
    const withFirst = fileManagerReducer(
      initialState,
      queueDeleteConfirmation({
        requestId: 'delete-1',
        itemCount: 1,
      }),
    );
    const withSecond = fileManagerReducer(
      withFirst,
      queueDeleteConfirmation({
        requestId: 'delete-2',
        itemCount: 3,
      }),
    );

    expect(withSecond.deleteConfirmationQueue).toEqual([
      { requestId: 'delete-1', itemCount: 1 },
      { requestId: 'delete-2', itemCount: 3 },
    ]);

    const resolved = fileManagerReducer(
      withSecond,
      removeDeleteConfirmation('delete-1'),
    );
    expect(resolved.deleteConfirmationQueue).toEqual([
      { requestId: 'delete-2', itemCount: 3 },
    ]);
  });
});
