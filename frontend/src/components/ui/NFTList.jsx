import LoadError from './LoadError';
import SkeletonLoader from './SkeletonLoader';

/** A list of assets with its loading, error, empty and "load more" states. `renderCard` draws one asset. */
const NFTList = ({ list, empty, renderCard }) => {
  if (list.isPending) return <SkeletonLoader />;
  if (list.nfts.length === 0) return list.isError ? <LoadError onRetry={list.refetch} /> : empty;

  return (
    <>
      {list.isError && !list.isFetchNextPageError && (
        <p role="alert" className="mb-6 p-4 text-sm text-red-400 border border-red-500/30 rounded-xl">
          Could not reach the SCAI network, so this list may be out of date.{' '}
          <button type="button" onClick={() => list.refetch()} className="inline-flex items-center min-h-11 px-1 underline text-[#66FCF1]">Try again</button>
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">{list.nfts.map(renderCard)}</div>
      {list.hasNextPage && (
        <div className="mt-12 flex flex-col items-center gap-4">
          <button type="button" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage} className="provenance-btn">
            {list.isFetchingNextPage ? 'Loading...' : 'Load More'}
          </button>
          {list.isFetchNextPageError && <p role="alert" className="text-sm text-red-400">Could not load more. Please try again.</p>}
        </div>
      )}
    </>
  );
};

export default NFTList;
