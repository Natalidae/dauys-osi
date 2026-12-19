# Real polls on Zcash testnet

Every record below is a shielded memo on Zcash **testnet**. You can recount each poll yourself with nothing but the two viewing keys:

```bash
node cli/audit.mjs --poll <poll id> --ledger-key <ledger key> --box-key <box key> --from <block>
```

## OSI ledger viewing key (the same for every poll of this OSI)

```
uviewtest159ysqatlhxcdsa0uqpve00xkjydn2zzuqthlv6zs3ck5zce92l3lz2ytgqaju5fu370yflmfd96at3ahm8fpurl9dx92qanvhwc6u70qjlnm9gfd9wnhff33nvujrdzks7m034qf6l8pftkjzajlupe7x7dgae0m4stttz2qnehvgy5ge6h0ec0fpzjzukrv2pgztgpu6e2pl6ftu2xjzzv8fxgpq7tqm59rtrzte22he6rt3zjptnwgcdv4e3p3ma3mgqaer675u3n9p3gz0vrc4mqdjpuqzex4gpk6fq5t3tc74uv0xxn5r0npmnlg0nmfzggtj3a035esm82zsd48lhwtz50hyuc4m6hlcc6rankm3f6ucv9yr2jqjnma5ysu9t2ffw0k97hd9sawdguntsmmgw6a5p6whttj9kzqr89xdk0wzwvguns6py6rlch3weuntjrv35zt6sz5pqddd7ap8ee2j55x2tf5jmer57jntc5gpxn6
```

## Poll 3 · `ekpqeje7xv` · the demo video: both cheating attempts rejected

6 apartments, quorum 50 %, window 12 blocks. Apartments 1–5 got a pass; 1, 2, 4 voted Yes and 3 voted No. Then apartment 1 voted a second time and apartment 6 (no pass) sent a forged ballot. Both were mined **inside** the window and rejected for the right reasons: *token already voted* and *token not in the register*. Result **Yes 3 · No 1 · Abstain 0**, 2 rejected, decision made.

| Step | Block | Transaction |
|---|---|---|
| POLL | 4763124 | [`2ed7b5cd…03e373`](https://testnet.zecblock.com/tx/2ed7b5cd4f08ab73a30696406c054478049aa29d3cdbdb5f4f856c939603e373) |
| REGISTER | 4763132 | [`a55497db…74854e`](https://testnet.zecblock.com/tx/a55497db1239bfaf9a73a7d9db74209917e56da60c42f2d739d50cdb3674854e) |
| Second vote (rejected) | 4763141 | [`a9e0d9fb…a4313a`](https://testnet.zecblock.com/tx/a9e0d9fb2148adcebfb129ae349c692c14cbdf896fb62c6ec757ab6a2ca4313a) |
| Forged ballot (rejected) | 4763142 | [`c33964f7…cfceb3e7`](https://testnet.zecblock.com/tx/c33964f78708effb42021e9cf2ef558769a6efd3971a19fb67183d78cfceb3e7) |
| Voting closed | 4763144 | REGISTER + 12 |
| CLOSE | 4763149 | [`806f1ef2…a4a45e`](https://testnet.zecblock.com/tx/806f1ef24ae4b80edb9d9f09c0bd37bcc4b0290d8df314697143d3f217a4a45e) |

Ballot box viewing key:

```
uviewtest1fa5n7rqdetdpyf3dr9qg7p4nz4q72cqmmrlgekjdxqwn9l6yy2et6stvdzcp07ty5wy2qqsk4h2gmy6tj78ugawncyexnaa4kl4wrq5zkzjqk90z8jth0hlsest29fmdylhzznxekc3mz4kmmht40j3n0t7kkyn8agfkfpuqp9gum3dc5044zx67wlwqm9agqpa2xx4gwu0t46s4rm853200v3kmtv79fk9k8a3avdenhsga26fxlvgstmhugnvxmfgjpsdvfpz3ssccxp493uhv0a6nfukkysskumxwjqm8r774eqv9nl2c35gst4ggujsk6wgrtvur3ct0jhaaqtepyzapc0efx6w2sdj9tdl7wxa8wy2g0un2yksvyrl67n44gh7g60c060jwnxjaqdjpylxzegsrenkyyhvmtvuaax7xg2ghd64japj73kkj5nyuvzpa5s6jyp0d30qz96904xqmhvmhyrhsur76k32hram3hvqp4qfv
```

```
Scanning Zcash testnet from block 4763119 with two view-only wallets…
  ledger  #4763149  806f1ef24ae4b80e…  DAU1|X|ekpqeje7xv|3,1,0|4|2|2fbb43e5fe5c4dc293173fad2b8c0615c04900a3389309b8ac740b2ad3c2f0…
  ledger  #4763132  a55497db1239bfaf…  DAU1|R|ekpqeje7xv|5|ziSsn40xlJKjlYcOYtsk_GBrw0N-aI9GchkNVJIEnOg|Hw
  ledger  #4763124  2ed7b5cd4f08ab73…  DAU1|P|ekpqeje7xv|6|50|12|{"b":"Abay St 10, Almaty","q":"Repair the roof for 4.2M ₸ from t…
  ballot box: 6 ballot memo(s)

  ✓ single-poll      1 POLL record(s)
  ✓ single-register  1 REGISTER record(s)
  ✓ single-close     1 CLOSE record(s)
  ✓ mined            POLL 4763124, REGISTER 4763132, CLOSE 4763149
  ✓ order            POLL 4763124 ≤ REGISTER 4763132, voting until 4763144 < CLOSE 4763149
  ✓ register-size    5 tokens, 5 apartments got a pass, 6 in the building
  ✓ box-key          the published ballot-box key is the one committed in CLOSE
  ✓ ballots-valid    4 valid ballots, 2 rejected, 5 registered
  ✓ tally            recount Yes: 3, No: 1, Abstain: 0 = published 3, 1, 0

  Repair the roof for 4.2M ₸ from the capital repair fund?
    Yes                3  ← decision
    No                 1
    Abstain            0
  valid 4/6, turnout 67%, quorum 50% met, rejected 2
    rejected a9e0d9fb2148adce… : token already voted in abc18a706b80dd6f6e47a6ca74cb4455e42c78aaaf6b599dadafab72a9102a04
    rejected c33964f78708effb… : token not in the register

HONEST: the published result matches the chain (7.9 s)
```

## Poll 1 · `tg95jyjg7f` · "Ремонт кровли за 4,2 млн ₸ из фонда капремонта?"

6 apartments, quorum 50 %, window 6 blocks. Apartments 1–5 got a pass; 4 voted. Result **За 3 · Против 1 · Воздерживаюсь 0**, decision made.

| Step | Block | Transaction |
|---|---|---|
| POLL | 4763061 | [`58ed8c2e…dc44ef4`](https://testnet.zecblock.com/tx/58ed8c2e985c6331a2acf2fac28d79dc418f72508e79020d1283fc778dc44ef4) |
| REGISTER | 4763075 | [`7c484a8f…28045fb`](https://testnet.zecblock.com/tx/7c484a8f32d23596755328306815ad9a90aeef857d8e6682c3dd836f028045fb) |
| Ballots | 4763079 | 4 shielded memos to the ballot box (not linkable to apartments) |
| Voting closed | 4763081 | REGISTER + 6 |
| CLOSE | 4763084 | [`7f342ec1…6c2848`](https://testnet.zecblock.com/tx/7f342ec17c6f8d705f6283d0135ea0eff7905b3e77ec0baa4ba61177b76c2848) |

Ballot box viewing key (published at the close):

```
uviewtest1gr0mzsz3arf2zy54p74tmxvgk2nch9dwhnm2mmkqc7cj82qwsr4nt8m9hcj4lw6234echmdcj5jq7kcgngpqy02m4rdyqkzafr0pm5srtwkv9tq8qwwfq809e2hvj03trh97kwxw8wde98pef2ha0t7pw74e2k04vsw4x83fz2rly7deg59080s5374nufm5j2pxq26xyxg5gmva0fd23lqtyg0k9kepgv25fcssf9ulslcf4f2h3v08pteqw4qn2k739efrx0mawkmfsw35fkyya0lsuqeu9mrmkkwvjrs07dfhv0a456jnsjknxhyte4846p2zys3x53rzfvluqlzucvdeq2qcl24k9ewuzn6qr3ytejg3y43xhhr3uqnr80rh9t6wl44ns052xa7ug5lam7ch5ydm082ksz0ce4p2rnsyfdyn0mjvxt93grwt8s8hdcl087kmhqcng8fztvpx99h5u8n38e254vedwa3gw3tx7qqkselh
```

```
node cli/audit.mjs --poll tg95jyjg7f --ledger-key <ledger key> --box-key <box key above> --from 4763058
```

```
Scanning Zcash testnet from block 4763058 with two view-only wallets…
  ledger  #4763084  7f342ec17c6f8d70…  DAU1|X|tg95jyjg7f|3,1,0|4|0|30762647f818d87ec00c9f410fe758e7132b14452e6282bd0511bd6ba0ea27…
  ledger  #4763075  7c484a8f32d23596…  DAU1|R|tg95jyjg7f|5|w1XR_y3X3RjTrfgJQ13oKySu049assR-v9Zl3OOHCkk|Hw
  ledger  #4763061  58ed8c2e985c6331…  DAU1|P|tg95jyjg7f|6|50|6|{"b":"ЖК «Алатау», ул. Абая 10","q":"Ремонт кровли за 4,2 млн ₸ и…
  ballot box: 4 ballot memo(s)

  ✓ single-poll      1 POLL record(s)
  ✓ single-register  1 REGISTER record(s)
  ✓ single-close     1 CLOSE record(s)
  ✓ mined            POLL 4763061, REGISTER 4763075, CLOSE 4763084
  ✓ order            POLL 4763061 ≤ REGISTER 4763075, voting until 4763081 < CLOSE 4763084
  ✓ register-size    5 tokens, 5 apartments got a pass, 6 in the building
  ✓ box-key          the published ballot-box key is the one committed in CLOSE
  ✓ ballots-valid    4 valid ballots, 0 rejected, 5 registered
  ✓ tally            recount За: 3, Против: 1, Воздерживаюсь: 0 = published 3, 1, 0

  Ремонт кровли за 4,2 млн ₸ из фонда капремонта?
    За                 3  ← decision
    Против             1
    Воздерживаюсь      0
  valid 4/6, turnout 67%, quorum 50% met, rejected 0

HONEST: the published result matches the chain (16.2 s)
```

## Poll 2 · `rbxvjb6buk` · late ballots are rejected

Same setup, in English. Apartment 1 voted a second time and apartment 6 sent a forged ballot, but both were mined in block 4763107, **after** the window closed at 4763105. The count rejects them for being late, which also shows the deadline rule working.

| Step | Block | Transaction |
|---|---|---|
| POLL | 4763097 | [`a964099a…3d2881`](https://testnet.zecblock.com/tx/a964099a0e446d2e0b432d16db125b2cf11effb18a0f191ba7548df1293d2881) |
| REGISTER | 4763099 | [`2bc8461b…209003`](https://testnet.zecblock.com/tx/2bc8461bdbcd091e1b7bad1c8f016ca655099a97f2cf76cc64e4b9b427209003) |
| CLOSE | 4763110 | [`73cdcf3d…e00173`](https://testnet.zecblock.com/tx/73cdcf3d0e23790f77b3fb607eba31fc4b64477e00b91ee29807fd236de00173) |

Ballot box viewing key:

```
uviewtest1nak0084myxkrr3x7wyklt62zh0dxjag527a3ee2pq7kuqna6tnk6z9w52dqtj0c3902ykagye8xqmpp3kkkekpgf0qsgwsmhut7yg02wnkv24a0drnudg0x8yjnc60f20qc6wxec55l0mxp0a94ealwws6s2q4uty2vr3crgycl4vfdrzkp6q35ekdwdzge5es3x9pnfa752s0sz48enhxks94548580guay64ghdgdxemkgdvz5aefvgvpw423gn5xlqhcdw3v460kpus3mzd66ajwufs7qk3sd7m700hdyeuzmrv3kvprkyxvlrd8nc24cvaxc95808l5mwaznhgcwwvmxh3zgjvmtlvaned44an8pad0vd8mwj02ca0utddpdnyvqqmknmy8w3j0mgtf5pxsfymcderesllxxtxuq4vj9crp7kd6tl9l4p98ez3ryrhxdutp8dvf6rxtytnx48mhh73q9mdzduht60hpmwtes4u3zjjuz
```

```
Scanning Zcash testnet from block 4763094 with two view-only wallets…
  ledger  #4763110  73cdcf3d0e23790f…  DAU1|X|rbxvjb6buk|3,1,0|4|2|ce63756081c5a3d30b623d92eb11ee2032eda0adb666a7b221ff8cb56a8d75…
  ledger  #4763099  2bc8461bdbcd091e…  DAU1|R|rbxvjb6buk|5|_bN-q7AOXLeN5rTFzX1KrVyYRFIPEaY31Oj_O_0V7sA|Hw
  ledger  #4763097  a964099a0e446d2e…  DAU1|P|rbxvjb6buk|6|50|6|{"b":"Abay St 10, Almaty","q":"Repair the roof for 4.2M ₸ from th…
  ballot box: 6 ballot memo(s)

  ✓ single-poll      1 POLL record(s)
  ✓ single-register  1 REGISTER record(s)
  ✓ single-close     1 CLOSE record(s)
  ✓ mined            POLL 4763097, REGISTER 4763099, CLOSE 4763110
  ✓ order            POLL 4763097 ≤ REGISTER 4763099, voting until 4763105 < CLOSE 4763110
  ✓ register-size    5 tokens, 5 apartments got a pass, 6 in the building
  ✓ box-key          the published ballot-box key is the one committed in CLOSE
  ✓ ballots-valid    4 valid ballots, 2 rejected, 5 registered
  ✓ tally            recount Yes: 3, No: 1, Abstain: 0 = published 3, 1, 0

  Repair the roof for 4.2M ₸ from the capital repair fund?
    Yes                3  ← decision
    No                 1
    Abstain            0
  valid 4/6, turnout 67%, quorum 50% met, rejected 2
    rejected 9b00af63018c80cd… : after the deadline block 4763105
    rejected 7061f4a7c56411a3… : after the deadline block 4763105

HONEST: the published result matches the chain (9.2 s)
```
