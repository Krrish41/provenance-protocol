import { createServer } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { createPublicClient } from 'viem';
import { scaiMainnet } from '../../src/utils/chain';
import { scaiNodes } from '../../src/utils/wagmi';

const servers = [];
afterEach(() => servers.splice(0).forEach((server) => { server.closeAllConnections(); server.close(); }));

/** A node on this computer. `answer` returns { result }, { error }, a status number, or nothing to stay silent. */
async function startNode(answer) {
  const node = { requests: 0 };
  const server = createServer(async (request, response) => {
    node.requests++;
    let body = '';
    for await (const chunk of request) body += chunk;
    const reply = answer();
    if (!reply) return;
    if (typeof reply === 'number') return response.writeHead(reply).end();
    const calls = JSON.parse(body);
    const answers = [calls].flat().map(({ id }) => ({ jsonrpc: '2.0', id, ...reply }));
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(Array.isArray(calls) ? answers : answers[0]));
  });
  servers.push(server);
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  node.url = `http://127.0.0.1:${server.address().port}`;
  return node;
}

const clientFor = (nodes, patience = 100) => createPublicClient({ chain: scaiMainnet, transport: scaiNodes(nodes.map(({ url }) => url), patience) });

describe('the two SCAI nodes', () => {
  it('uses only the first one while it is healthy', async () => {
    const nodes = [await startNode(() => ({ result: '0x1' })), await startNode(() => ({ result: '0x2' }))];
    expect(await clientFor(nodes, 2000).getBlockNumber()).toBe(1n);
    expect(nodes[1].requests).toBe(0);
  });

  it.each([['hangs', undefined], ['is down', 503], ['has lost its data', { error: { code: -32000, message: 'missing trie node' } }]])(
    'takes the answer of the second one when the first one %s', async (_, reply) => {
      const nodes = [await startNode(() => reply), await startNode(() => ({ result: '0x2' }))];
      const start = performance.now();
      expect(await clientFor(nodes).getBlockNumber()).toBe(2n);
      expect(performance.now() - start).toBeLessThan(1000);
    });

  it('does not ask again when the contract has refused a call', async () => {
    const nodes = [await startNode(() => ({ error: { code: 3, message: 'execution reverted', data: '0x' } })), await startNode(() => ({ result: '0x' }))];
    await expect(clientFor(nodes).call({ to: `0x${'11'.repeat(20)}`, data: '0x12345678' })).rejects.toThrow(/reverted/);
    expect(nodes.map(({ requests }) => requests)).toEqual([1, 0]);
  });

  it('fails when both fail', async () => {
    const nodes = [await startNode(() => 503), await startNode(() => 503)];
    await expect(clientFor(nodes).getBlockNumber()).rejects.toThrow();
  });
});
