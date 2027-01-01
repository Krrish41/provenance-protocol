import LoadError from './LoadError';
import SkeletonLoader from './SkeletonLoader';

/** A list of pieces with its loading, error, empty and "load more" states. `renderList` draws the pieces. */
const NFTList = ({ list, empty, renderList }) => {
  if (list.isPending) return <SkeletonLoader />;
  if (list.nfts.length === 0) return list.isError ? <LoadError onRetry={list.refetch} /> : empty;

  return (
    <>
      {list.isError && !list.isFetchNextPageError && (
        <p role="alert" className="mb-8 text-base text-bad">
          Could not reach the SCAI network, so this list may be out of date.{' '}
          <button type="button" onClick={() => list.refetch()} className="inline-flex items-center min-h-11 px-1 underline underline-offset-4 text-lime cursor-pointer">Try again</button>
        </p>
      )}
      {renderList(list.nfts)}
      {list.hasNextPage && (
        <div className="mt-16 flex flex-col items-center gap-4">
          <button type="button" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage} className="btn">
            {list.isFetchingNextPage ? 'Loading...' : 'Load more'}
          </button>
          {list.isFetchNextPageError && <p role="alert" className="text-base text-bad">Could not load more. Please try again.</p>}
        </div>
      )}
    </>
  );
};

export default NFTList;
