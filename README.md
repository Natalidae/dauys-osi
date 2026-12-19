# Dauys: a secret vote and a checkable result for apartment owners

**Category: Governance & Coordination** · Zcash Build Weekend Kazakhstan 2026 · Zcash **testnet**

*Dauys* (Дауыс) is Kazakh for "voice" and "vote".

Since 2020 every apartment building in Kazakhstan is run by an **OSI** (объединение собственников имущества, owners' association). Owners vote on real money: roof repairs, the capital repair fund, a new manager, the yearly budget. Today those votes happen through paper signature sheets carried from door to door, or polls in a WhatsApp chat. Everyone sees how each neighbour voted, and the chair counts the result alone. Residents have no way to check the count, and disputes end up in court.

Dauys gives an OSI a **secret ballot with a result anyone can recount**:

- **One vote per apartment.** The chair checks ownership the usual way, then gives each apartment one voting pass. The pass is signed *blind*, so the chair never learns which pass belongs to which apartment.
- **Secret.** Each ballot is a **shielded Zcash memo** sent to a ballot box that nobody can open until voting ends. Afterwards ballots are public but cannot be linked to apartments.
- **Checkable.** The question, the register of voters, and the result are published on Zcash. When the poll closes, the ballot box **viewing key** is published, so any resident can recount every ballot. Each owner can also find their own ballot and see it was counted.

---

## 1. Team

Solo project.

- Name: Asel Sagynbek (Асель Сагынбек)
- Role: everything: idea, product, protocol design, development with Claude Code, testing on testnet, demo video

## 2. Project Description

**What problem does it solve?**
OSI decisions are binding on every owner and often involve millions of tenge, but the vote has no secrecy and no audit. Neighbours are pressured because everyone sees their vote. A chair can fill in signatures for absent owners or "lose" sheets. A losing side has no evidence. Online polls in chats are worse: anyone in the chat can vote, and one person can vote many times.

**Who is it for?**
OSI chairs and audit commissions (ревизионная комиссия), apartment owners, and the property managers and city services that work with OSIs. The same flow fits any group that votes by member units: garage cooperatives, dacha associations, student councils.

**How does it work?**

```
 chair (OSI)                       Zcash testnet                          owner's phone
  │── POLL memo ───────────────▶ OSI ledger: question, options, units, quorum, window
  │                                                       secret k made on the phone
  │                                                       token = H(poll, k)
  │◀── "apartment 7, here are my papers" + blinded token ───────────────────────┤
  │── blind RSA signature (the chair cannot see the token) ────────────────────▶│
  │◀── token + signature, handed in anonymously, later ─────────────────────────┤
  │── REGISTER memo ───────────▶ ledger: Merkle root of tokens + bitmap of apartments
  │                                                       phone checks: my token is in ✓
  │                               ballot box (new key per poll) ◀── shielded memo:
  │                                                       k, choice, Merkle proof
  │   … window closes (REGISTER height + N blocks) …
  │   fresh view-only wallet opens the box, counts the first valid ballot per token
  │── CLOSE memo ──────────────▶ ledger: counts, valid, rejected, hash of the box key
  │   box viewing key published
  ▼
 any resident: two empty wallets + two viewing keys → recount → same result?
```

The app has three tabs, in Russian, Kazakh and English:

| Tab | What it does |
|---|---|
| **OSI chair** | Create a poll (question, 2–4 options, apartments, quorum, voting window in blocks) and publish it on Zcash. See which apartments got a pass and how many anonymous tokens were handed in. Open voting. After the close: the result with quorum and majority, the four transactions, and both viewing keys. |
| **Owner's phone** | Pick an apartment. Get a pass: the secret is made in the browser, the token is signed blind, then handed in anonymously after a random delay. Check that your token is in the published register. Vote, or copy a `zcash:` payment link (ZIP 321) to vote from your own wallet. After the close, see that your ballot was counted. Two buttons show attacks: vote a second time, and stuff a forged ballot. |
| **Check the result** | Enter the poll ID and the two published viewing keys. Two fresh view-only wallets scan testnet and recount everything. |

A command-line auditor (`cli/audit.mjs`) does the same recount without the server.

## 3. Zcash Integration

**How does the project use Zcash?**

| Zcash feature | Used for |
|---|---|
| **Shielded memos** (ZIP 302) | Every record is a text memo in a shielded output: `POLL`, `REGISTER`, `CLOSE` to the OSI ledger, and each `BALLOT` to the ballot box. |
| **Encryption to the recipient** | A ballot is encrypted to the ballot-box address. Until the box key is published, nobody can read it: not the chair's server, not other owners, not chain observers. The chain does not show who sent it either. |
| **Full viewing keys** (ZIP 32, ZIP 316) | The OSI ledger account only receives records. Its UFVK is public, so any resident can read the records. Each poll has its **own ballot box**, made in a throwaway wallet whose spending key is discarded. Its UFVK is sealed until the close, then published. Its hash is committed in the `CLOSE` memo. |
| **View-only wallets** | The count itself is made the way any auditor would make it: a fresh in-memory wallet imports only the box UFVK and scans the chain. |
| **Block heights** | The voting window is *REGISTER height + N blocks*. A ballot mined after the last block is rejected. Order is checked against chain heights, not server clocks. |
| **Multi-output transactions** | The `POLL` transaction also gives fee money to the demo owner wallets, so the whole flow runs from one faucet payout. |
| **ZIP 321 payment URIs** | Owners with their own wallet get a `zcash:` link carrying the box address, 0.00001 TAZ and the ballot as the memo. |

**Which Zcash tools, libraries or protocols does it use?**
- [`@zcashlabs/zcash.js` 2.0.1](https://www.npmjs.com/package/@zcashlabs/zcash.js): the wallet (WASM Rust engine, local proving), shielded sends with memos, history, viewing-key export and import, light client.
- lightwalletd `testnet.zec.rocks` (protocol v0.7.0).
- Ironwood shielded pool (testnet, NU8), unified addresses, UFVKs.
- Testnet faucet `faucet.testnet.valargroup.dev`; explorer `testnet.zecblock.com`.

**What information remains private, and who can access it?**

| Information | Who can see it | When |
|---|---|---|
| An owner's secret `k` | Only that owner's phone | Until they vote. Then it is inside the encrypted ballot |
| Which token belongs to which apartment | **Nobody**, the chair included: the pass is signed blind | Never |
| Which apartments registered | Everyone (bitmap in `REGISTER`) | From the REGISTER block. This is how residents spot ghost voters |
| The ballots (k, choice) | Nobody | Until the voting window closes |
| The ballots (k, choice) | Everyone with the published box key | After the close. They cannot be linked to apartments |
| How a given apartment voted | Nobody, unless the owner shows their own `k` | Never |
| Who sent a ballot, amounts, balances | Nobody. The chain shows only shielded outputs | Never |
| Question, options, counts, quorum, register root | Everyone with the ledger viewing key | From the block they are mined in |

## 4. Installation

- **Prerequisites:** Node.js 22.3+ on Linux or macOS. Internet access to `testnet.zec.rocks:443` and, on the first send, to `download.z.cash` (Sapling proving parameters, about 51 MB, checked against pinned SHA-256s).
- **Dependencies:** `@zcashlabs/zcash.js@2.0.1`, `@noble/hashes@2.5.1` (SHA-256 in both Node and the browser), `@scure/bip39@2.4.0`. The server uses `node:http`; the UI is plain HTML and JS with no build step. Blind RSA uses only JavaScript `BigInt` and `node:crypto` for key generation.
- **Installation steps:**

```bash
git clone https://github.com/Natalidae/dauys-osi.git
```

```bash
cd dauys-osi
```

```bash
npm install
```

`npm install` runs `scripts/patch-sdk.mjs`, which makes two small, idempotent changes to the SDK (see *Known issues*).

## 5. Running the Project

- **Configuration requirements:** none for testnet. Optional environment variables:

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8788` | HTTP port |
| `DAUYS_DATA` | `./data` | Wallet, mnemonic, polls and sealed keys (git-ignored) |
| `CONFIRMATIONS` | `1` | Confirmations before spending (testnet speed) |
| `ZCASH_LIGHTWALLETD` | `https://testnet.zec.rocks:443` | lightwalletd endpoint |

- **Commands to run the project:**

```bash
npm start
```

Open http://localhost:8788. On first start the chair wallet is created in `data/chair/`, with a new 24-word mnemonic in `data/chair/chair.mnemonic` (file mode 600).

**Fund the chair once.** Take `chair.address` from http://localhost:8788/api/status and request testnet TAZ at https://faucet.testnet.valargroup.dev (0.125 TAZ per day). The first poll sends 0.0006 TAZ of fee money to each of the 6 demo phones; after that one poll costs about 0.0003 TAZ in fees.

## 6. Testing

**Automated tests** (pure protocol, no network):

```bash
npm test
```

Expected: `# pass 14` and `# fail 0`. They cover:
- poll validation and memo round trips;
- tokens bound to the poll;
- blind signatures: a round trip through the wire format, unlinkable blinding, and a pass that fails for another token or another poll;
- the register: bitmap, double registration, more tokens than passes;
- every memo under 512 bytes at the limits (400 apartments, longest question and options, a 9-level Merkle proof);
- counting: one vote per apartment, first ballot wins, and forged, late, early, unmined and out-of-range ballots rejected;
- no winner on a tie or without a majority;
- the auditor catches a falsified tally, a swapped box key, a hidden ballot and a second REGISTER (ghost voters).

**End-to-end on testnet** (about 15 minutes, mostly waiting for blocks):

1. `npm start`, open http://localhost:8788, and fund the chair if the balance is 0.
2. **OSI chair** tab: press *Publish on Zcash*. Wait for the POLL block (state *registration*).
3. **Owner's phone** tab: for apartments 1–5, press *Get my voting pass*. Three ticks appear: secret made, signed blind, token handed in.
4. **OSI chair** tab: apartments 1–5 are highlighted, and 5 of 5 tokens are handed in. Press *Close registration and open voting*.
5. **Owner's phone** tab: once the REGISTER block is mined, each phone shows *Your token is in the published register*. Vote from a few apartments. Optionally press *Try to vote a second time*, or pick apartment 6 and *Try to stuff a forged ballot*.
6. Wait for the window to close (6 blocks by default). **OSI chair** shows the result, quorum, rejected ballots and both viewing keys. On the phone, each apartment sees *Your vote was counted* with its choice.
7. **Check the result** tab (or *Recount it yourself*): expected **Honest result** and every check green.
8. Independent auditor, with no server involved:

```bash
node cli/audit.mjs --poll <poll id> --ledger-key <ledger viewing key> --box-key <box viewing key> --from <block>
```

Expected: `HONEST: the published result matches the chain` and exit code 0.

**Real polls on testnet that you can recount right now:** see [`docs/demo-polls.md`](docs/demo-polls.md) for the poll IDs, the transactions, both viewing keys and the CLI output.

## 7. Project Limitations

**Trust model: what it guarantees and what it does not.**
- ✅ One vote per apartment that got a pass. A second ballot with the same token is rejected, and so is a ballot whose token is not in the register.
- ✅ The chair cannot see how anyone voted, and cannot link a ballot to an apartment: the pass was signed blind.
- ✅ The chair cannot add ghost voters without being caught. A ghost apartment shows in the public bitmap, and a ghost token pushes a real owner's token out, which that owner's phone reports.
- ✅ The chair cannot change the count, hide a ballot or swap the box key. Any resident's recount would differ, and the box key hash is fixed in `CLOSE`.
- ⚠️ **The chair's server makes the ballot box and could peek before the close.** The server does not load the box key until the window ends, but an operator who controls the machine could. Fix: let the audit commission make the box and hold its key, or split it with threshold decryption.
- ⚠️ **Timing:** the chair sees when a pass is issued and when a token is handed in. The phone waits a random 4–8 s in the demo. In real use, tokens should be handed in later, through another channel, or batched.
- ⚠️ **Receipt:** an owner can prove how they voted by showing their `k`. That stops nobody from selling a vote. Receipt-free voting needs re-randomisable encryption and is future work.
- ⚠️ An owner whose pass was issued but who never handed in a token leaves a free slot. The chair could fill it with its own signature. That owner's phone then shows *Your token is not in the register*. The demo opens voting only after all passes are handed in.
- ⚠️ Blind RSA is the textbook full-domain-hash variant, not the audited RFC 9474 suite.

**Incomplete features:**
- Ownership checks (documents, the state register of property) are out of band. The demo trusts the button.
- Weighted voting by floor area (used for some OSI questions) is not implemented: one apartment, one vote.
- Owners can vote from their own wallet only if it can send to **Ironwood** testnet addresses. Otherwise the demo phone wallets are used, which is what the demo video shows. The demo phone wallets live on the server, so in the demo the server signs and broadcasts the ballot memo. With your own wallet, nothing passes through the server.
- No mainnet mode. Testnet only; the code has not been audited. **Not for legally binding decisions.**

**Known issues:**
- `@zcashlabs/zcash.js` 2.0.1 does not yet list lightwallet protocol `v0.7.0`, which `testnet.zec.rocks` now reports. `scripts/patch-sdk.mjs` adds it to the accepted list, and also lets the Node gRPC client honour `https_proxy` (no effect when it is not set).
- The SDK refuses zero-value payments, so each record output carries 1,000 zatoshi (0.00001 TAZ).
- A second ballot from the same demo wallet waits for the next block, because the wallet's change from the first ballot is not yet confirmed.

---

### Repository map

```
lib/protocol.mjs   pure protocol: tokens, register, Merkle proofs, memo formats, counting (Node + browser)
lib/blind.mjs      blind RSA-FDH passes on BigInt (Node + browser)
lib/verify.mjs     pure auditor: one check per rule, plus owners' receipts
lib/chain.mjs      Zcash layer on zcash.js: chair / ledger / demo phones, ballot boxes, memo reading, view-only scan
lib/poll.mjs       resumable poll engine: announcing → registering → opening → voting → counting → closed
server/index.mjs   HTTP API + static UI (node:http)
public/            UI (RU / KZ / EN), runs the owner's cryptography in the browser
cli/audit.mjs      standalone recount
test/              node:test suite
```

### Memo formats (all under 512 bytes)

```
DAU1|P|<pollId>|<units>|<quorum %>|<window blocks>|{"b":building,"q":question,"o":[options]}
DAU1|R|<pollId>|<token count>|<Merkle root b64url>|<apartment bitmap b64url>
DAU1|B|<pollId>|<k b64url>|<choice>|<leaf index>|<Merkle proof b64url, "." separated>   (to the ballot box)
DAU1|X|<pollId>|<counts, comma separated>|<valid>|<rejected>|<SHA-256 of the box viewing key, hex>
DAU1|F|<pollId>|<apartment>                                                            (fee money to a demo phone)
```

All hashes are SHA-256 with domain separation (`DAU1/<label>`) and length-prefixed fields. Leaves are sorted, so a leaf's position says nothing about the apartment.

### What was built during the Build Weekend, what was reused, and AI use

Everything in this repository was written during Zcash Build Weekend (19–20 December 2026). The wallet plumbing in `lib/chain.mjs` (opening the wallet, batched memo sends with retries, reading memos, view-only scans) and `scripts/patch-sdk.mjs` were adapted from our other Build Weekend project, [fair-mafia-zcash](https://github.com/Natalidae/fair-mafia-zcash), written the same weekend. The voting protocol, blind passes, auditor, engine, server and UI are new. **Claude Code (Anthropic) was used heavily as a coding assistant**: it wrote most of the code, the tests and the first draft of this README, and ran the testnet experiments with the team. Third-party code is used only through the npm dependencies listed above, under their licenses.

### License

MIT
