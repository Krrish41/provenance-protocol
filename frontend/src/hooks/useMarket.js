import { useCallback } from 'react';
import { useInfiniteQuery, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useConfig } from 'wagmi';
import { MARKETPLACE_ADDRESS } from '../utils/contract';
import {
  fetchHeldCount, fetchHeldPage, fetchItem, fetchListedCount, fetchListedPage, fetchListingFee, fetchMarketCount, fetchMarketPage, PAGE_SIZE, sendCall,
} from '../utils/market';
import { fetchHistory } from '../utils/history';
import { fetchMetadata } from '../utils/metadata';

const FRESH_FOR = 30_000;
const marketKey = (...parts) => ['market', MARKETPLACE_ADDRESS, ...parts];

/** Adds name, description and image to each item. Cards appear at once and fill in as each file arrives. */
function useDetails(items) {
  return useQueries({
    queries: items.map((item) => ({
      queryKey: ['metadata', item.uri, item.tokenId],
      queryFn: () => fetchMetadata(item),
      enabled: !item.details,
      staleTime: Infinity, // the contract never changes the address of a token's details
      gcTime: Infinity,
      retry: 1,
    })),
    combine: (results) => items.map((item, index) => {
      const details = item.details ?? results[index].data;
      const isFailed = !!details?.isFailed || (!details && results[index].isError);
      return {
        ...item,
        name: details?.name ?? `Asset #${item.tokenId}`,
        description: details?.description ?? (isFailed ? 'The details of this asset could not be loaded.' : 'Loading details...'),
        image: details?.image ?? '',
        isPending: !details && !isFailed,
        isFailed,
      };
    }),
  });
}

const joinPages = ({ pages }) => pages.flat();
const NO_ITEMS = [];

function useNfts(queryKey, fetchPage) {
  const { data = NO_ITEMS, isPending, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    initialPageParam: 0,
    getNextPageParam: (page) => (page.length === PAGE_SIZE ? page.at(-1).tokenId : undefined),
    select: joinPages,
    staleTime: FRESH_FOR,
    retry: false, // the nodes are already asked twice
  });
  return { nfts: useDetails(data), isPending, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError };
}

export function useMarketNfts() {
  const config = useConfig();
  return useNfts(marketKey('all'), (before) => fetchMarketPage(config, before));
}

export function useListedNfts(account) {
  const config = useConfig();
  return useNfts(marketKey('listed', account), (before) => fetchListedPage(config, account, before));
}

export function useHeldNfts(account) {
  const config = useConfig();
  return useNfts(marketKey('held', account), (before) => fetchHeldPage(config, account, before));
}

/** One asset. `nft` is null if there is no token with this number. */
export function useNft(tokenId) {
  const config = useConfig();
  const queryClient = useQueryClient();
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: marketKey('item', tokenId),
    queryFn: () => fetchItem(config, tokenId),
    staleTime: FRESH_FOR,
    retry: false,
    // A list that was open before already has it.
    placeholderData: () => queryClient.getQueriesData({ queryKey: marketKey() })
      .flatMap(([, list]) => list?.pages?.flat() ?? []).find((item) => item.tokenId === tokenId),
  });
  const [nft] = useDetails(data ? [data] : NO_ITEMS);
  return { nft: data === null ? null : nft, isPending, isError, refetch };
}

/** What has happened to an asset since its mint, oldest first. */
export function useHistory(tokenId) {
  return useQuery({ queryKey: marketKey('history', tokenId), queryFn: () => fetchHistory(tokenId), staleTime: FRESH_FOR, retry: 1 });
}

/** How many assets are for sale, or undefined while that is unknown. */
export function useMarketCount() {
  const config = useConfig();
  return useQuery({ queryKey: marketKey('count'), queryFn: () => fetchMarketCount(config), staleTime: FRESH_FOR }).data;
}

/** How many assets a wallet has, listed or not, or undefined while that is unknown. */
export function useAccountCount(account) {
  const config = useConfig();
  return useQuery({
    queryKey: marketKey('count', account),
    queryFn: async () => (await Promise.all([fetchListedCount(config, account), fetchHeldCount(config, account)])).reduce((a, b) => a + b),
    staleTime: FRESH_FOR,
  }).data;
}

/** The fee for one listing in wei, or undefined while it is unknown. */
export function useListingFee() {
  const config = useConfig();
  return useQuery({ queryKey: marketKey('fee'), queryFn: () => fetchListingFee(config), staleTime: FRESH_FOR }).data;
}

/** Sends a marketplace call, then refreshes the lists and the wallet balance everywhere on the site. */
export function useSendCall() {
  const config = useConfig();
  const queryClient = useQueryClient();

  return useCallback(async (call) => {
    const refresh = () => queryClient.invalidateQueries({ predicate: ({ queryKey }) => !['metadata', 'picture'].includes(queryKey[0]) });
    try {
      return await sendCall(config, call);
    } finally {
      // Also after a failure: it often means that somebody else was faster.
      refresh();
      // Once more, because the node that answers can be a block behind the one that saw the transaction.
      setTimeout(refresh, 4000);
    }
  }, [config, queryClient]);
}
