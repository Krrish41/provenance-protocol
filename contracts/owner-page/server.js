// Serves the owner page to this computer only. It is not part of the website and is never deployed.
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";

const PORT = Number(process.env.OWNER_PAGE_PORT || 5203);
const RPC_URL = process.env.OWNER_PAGE_RPC || "https://mainnet-rpc.scai.network";
const DEPLOYMENT = process.env.OWNER_PAGE_DEPLOYMENT || new URL("../../frontend/src/utils/deployment.json", import.meta.url);
const ARTIFACT = new URL("../artifacts/contracts/NFTMarketplace.sol/NFTMarketplace.json", import.meta.url);
const ORIGINS = [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`];

const here = (name) => new URL(name, import.meta.url);
const FILES = {
  "/": [here("index.html"), "text/html"],
  "/page.js": [here("page.js"), "text/javascript"],
  "/page.css": [here("page.css"), "text/css"],
  "/ethers.js": [here("../node_modules/ethers/dist/ethers.min.js"), "text/javascript"],
  "/contract.json": [ARTIFACT, "application/json"],
  "/deployment.json": [DEPLOYMENT, "application/json"],
};

async function readCode(address) {
  const response = await fetch(RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getCode", params: [address, "latest"] }),
    signal: AbortSignal.timeout(20_000),
  });
  return (await response.json()).result;
}

/** Points the website to a contract, but only if exactly our contract is at that address. */
async function saveDeployment(request) {
  let body = "";
  for await (const chunk of request) body += chunk;
  const { address } = JSON.parse(body);
  if (typeof address !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(address)) return [400, "This is not a contract address."];

  const { deployedBytecode } = JSON.parse(await readFile(ARTIFACT, "utf8"));
  const code = await readCode(address);
  if (code !== deployedBytecode) return [409, "The marketplace contract was not found at this address yet."];

  await writeFile(DEPLOYMENT, `${JSON.stringify({ address }, null, 2)}\n`);
  return [200, "Saved."];
}

const server = createServer(async (request, response) => {
  const reply = (status, body, type = "text/plain") => {
    response.writeHead(status, { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-store", "X-Frame-Options": "DENY" });
    response.end(body);
  };
  // Other websites that are open in the same browser must not be able to use this server.
  if (!ORIGINS.includes(`http://${request.headers.host}`)) return reply(403, "Forbidden");

  try {
    const { pathname } = new URL(request.url, ORIGINS[0]);
    if (request.method === "POST" && pathname === "/deployment") {
      if (!ORIGINS.includes(request.headers.origin)) return reply(403, "Forbidden");
      return reply(...(await saveDeployment(request)));
    }
    // Any other .html file in this folder is a page as well, for example for a one-time task.
    const isPage = /^\/[\w-]+\.html$/.test(pathname);
    const [file, type] = FILES[pathname] ?? (isPage ? [here(`.${pathname}`), "text/html"] : []);
    if (!file) return reply(404, "Not found");
    reply(200, await readFile(file), type);
  } catch (error) {
    if (error.code === "ENOENT") return reply(404, "Not found");
    reply(500, error.message);
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Owner page: ${ORIGINS[0]}\nIt stays open until you press Ctrl+C.`);
});
