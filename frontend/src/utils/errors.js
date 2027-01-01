export const NOT_ENOUGH_FUNDS = 'Not enough SCAI in this wallet for the amount plus the network fee.';
export const NETWORK_PROBLEM = 'The SCAI network did not answer. Please try again in a moment.';

const CONTRACT_ERRORS = {
  PriceMustBeGreaterThanZero: 'The price must be greater than 0.',
  PriceMustBeEqualToListingPrice: 'The listing fee has just changed. Please try again.',
  PleaseSubmitAskingPrice: 'The price of this piece has changed. Please try again.',
  CannotBuyOwnItem: 'This is your own piece. To get it back, take it off the market in the dashboard.',
  NotItemOwner: 'This piece does not belong to the connected wallet.',
  ItemNotListed: 'This piece is no longer for sale.',
  InvalidTokenURI: 'Name and description are too long. Please shorten them.',
};

const find = (error, test) => (typeof error?.walk === 'function' ? error.walk(test) : test(error) ? error : null);
const hasName = (...names) => (error) => names.includes(error?.name);

/** Whether the contract itself said no. */
export const isRevert = (error) => !!find(error, hasName('ContractFunctionRevertedError'));

/** One readable sentence for errors from the wallet, the network, the contract or an upload. */
export function describeError(error, fallback = 'Something went wrong. Please try again.') {
  if (find(error, (e) => e?.code === 4001 || e?.name === 'UserRejectedRequestError')) {
    return 'You rejected the request in your wallet.';
  }
  if (find(error, (e) => e?.code === -32002)) {
    return 'Your wallet already has an open request. Please open the wallet and answer it.';
  }

  const revert = find(error, hasName('ContractFunctionRevertedError'));
  const known = CONTRACT_ERRORS[revert?.data?.errorName];
  if (known) return known;

  if (/insufficient funds|enough funds|exceeds the balance/i.test(`${error?.message} ${error?.details}`)) {
    return NOT_ENOUGH_FUNDS;
  }
  if (find(error, hasName('HttpRequestError', 'TimeoutError'))) return NETWORK_PROBLEM;
  return error?.shortMessage || error?.message || fallback;
}
