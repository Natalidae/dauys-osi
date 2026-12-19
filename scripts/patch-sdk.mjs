// Two small, idempotent fixes to @zcashlabs/zcash.js 2.0.1 (see README, "Known issues").
// 1. testnet.zec.rocks now reports lightwallet protocol "v0.7.0"; 2.0.1 only knows
//    "v0.7.0-pq.1". The SDK's own notes say the messages it uses are unchanged.
// 2. The Node gRPC transport hard-disables HTTP proxies. We let grpc-js honour the
//    standard https_proxy / grpc_proxy variables (no effect when none is set).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'node_modules', '@zcashlabs', 'zcash.js', 'dist', 'src', 'clients');
const patches = [
  ['light-server-observation.js', "['v0.5.0', 'v0.6.0', 'v0.7.0-pq.1']", "['v0.5.0', 'v0.6.0', 'v0.7.0-pq.1', 'v0.7.0']"],
  ['grpc-node.js', "'grpc.enable_http_proxy': 0", "'grpc.enable_http_proxy': 1"],
];
for (const [file, from, to] of patches) {
  const path = join(root, file);
  if (!existsSync(path)) { console.warn(`patch-sdk: ${file} not found, skipped`); continue; }
  const src = readFileSync(path, 'utf8');
  if (src.includes(to)) continue;
  if (!src.includes(from)) { console.warn(`patch-sdk: pattern not found in ${file}, skipped`); continue; }
  writeFileSync(path, src.replace(from, to));
  console.log(`patch-sdk: patched ${file}`);
}
