import { useCallback, useMemo } from 'react';
import { useInfiniteQuery, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useConfig } from 'wagmi';
import { MARKETPLACE_ADDRESS } from '../utils/contract';
import {
  fetchHeldCount, fetchHeldPage, fetchItem, fetchListedCount, fetchListedPage, fetchListingFee, fetchMarketCount, fetchMarketPage, PAGE_SIZE, sendCall,
} from '../utils/market';
import { fetchHistory, fetchStories } from '../utils/history';
import { fetchMetadata } from '../utils/metadata';
import { knownPiece } from '../utils/pieces';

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
        name: details?.name ?? `Piece #${item.tokenId}`,
        description: details?.description ?? (isFailed ? 'The details of this piece could not be loaded.' : 'Loading details...'),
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

/** One piece. `nft` is null if there is no token with this number. */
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

const dataOf = (results) => results.map(({ data }) => data);

/** Asks for pieces one by one, as far as `isWanted` says so. In the same order: undefined without an answer, null if there is no such token. */
function useItems(tokenIds, isWanted) {
  const config = useConfig();
  return useQueries({
    queries: tokenIds.map((tokenId) => ({
      queryKey: marketKey('item', tokenId),
      queryFn: () => fetchItem(config, tokenId),
      enabled: isWanted(tokenId),
      staleTime: FRESH_FOR,
      retry: false,
    })),
    combine: dataOf,
  });
}

/** Some pieces by their numbers, in the same order. Only those that are not for sale and not part of the site are asked for one by one. */
export function usePieces(tokenIds) {
  const { nfts, isPending } = useMarketNfts();
  const inMarket = (tokenId) => nfts.find((nft) => nft.tokenId === tokenId);
  const items = useItems(tokenIds, (tokenId) => !isPending && !knownPiece(tokenId) && !inMarket(tokenId));
  const found = useDetails(items.map((item, index) => item
    ?? { tokenId: tokenIds[index], details: { name: knownPiece(tokenIds[index])?.name ?? `Piece #${tokenIds[index]}` } }));
  return tokenIds.map((tokenId, index) => inMarket(tokenId) ?? found[index]);
}

/**
 * The present state of some pieces, in the same order, or undefined while the network has not answered. What the first page
 * of the market does not have is asked for one by one: it has been sold or taken back, or it is further down in the list.
 */
export function usePresent(tokenIds) {
  const { nfts, isPending, isError } = useMarketNfts();
  const items = useItems(tokenIds, (tokenId) => !isPending && !isError && !nfts.some((nft) => nft.tokenId === tokenId));
  return useMemo(
    () => tokenIds.map((tokenId, index) => nfts.find((nft) => nft.tokenId === tokenId) ?? items[index] ?? undefined),
    [tokenIds, nfts, items],
  );
}

/** What has happened to a piece since its mint, oldest first. */
export function useHistory(tokenId) {
  return useQuery({ queryKey: marketKey('history', tokenId), queryFn: () => fetchHistory(tokenId), staleTime: FRESH_FOR, retry: 1 });
}

/** What has happened to all pieces. With `isLive` the explorer is asked again every half a minute while the page is open. */
export function useStories({ isLive = false } = {}) {
  return useQuery({ queryKey: marketKey('stories'), queryFn: fetchStories, staleTime: FRESH_FOR, refetchInterval: isLive && FRESH_FOR, retry: 1 });
}

/** How many pieces are for sale, or undefined while that is unknown. */
export function useMarketCount() {
  const config = useConfig();
  return useQuery({ queryKey: marketKey('count'), queryFn: () => fetchMarketCount(config), staleTime: FRESH_FOR }).data;
}

/** How many pieces a wallet has, listed or not, or undefined while that is unknown. */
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
