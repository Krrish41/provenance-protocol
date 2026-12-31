// The first token of the marketplace. The start page shows it without asking the network, because a mint never changes.
// Source: https://explorer.securechain.ai/tx/0xefb9c9ebf0e3f6dea166453b7078f9134cf88f9520bb8e8ca34486c985bc3a4a

const HASH = '0xefb9c9ebf0e3f6dea166453b7078f9134cf88f9520bb8e8ca34486c985bc3a4a';
const MAKER = '0x573c0e04B63bB545fFb759d24539f71dd85999cB';
const TIME = Date.UTC(2026, 11, 31, 16, 4, 15);

export const FIRST_TOKEN = {
  tokenId: 1,
  name: 'Contract Fingerprint',
  market: '0x67c7Dcb2A1eD86a11aDCE6058a0B38C43bc091d2', // its picture is made from this address
  hash: HASH,
  maker: MAKER,
  history: [
    { kind: 'minted', who: MAKER, time: TIME, hash: HASH },
    { kind: 'listed', who: MAKER, price: '0.01', time: TIME, hash: HASH },
  ],
};
