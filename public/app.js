// Dauys browser app. The owner's secret is created and kept HERE, in the browser.
import { b64u, ballotProof, hex, memo, randomSecret, tokenOf } from '/lib/protocol.mjs';
import { blind, decodeInt, decodePub, encodeInt, unblind } from '/lib/blind.mjs';

const T = {
  ru: {
    tagline: 'Тайный голос собственника, проверяемый итог ОСИ — на Zcash',
    'tab.chair': 'Председатель ОСИ', 'tab.phone': 'Телефон собственника', 'tab.audit': 'Проверить итог',
    'chair.new': 'Новое голосование', 'f.building': 'Дом', 'f.question': 'Вопрос', 'f.options': 'Варианты (через запятую, 2–4)',
    'f.units': 'Квартир в доме', 'f.quorum': 'Кворум, %', 'f.window': 'Окно, блоков',
    'chair.newHelp': 'Один голос — одна квартира (ст. 42 Закона РК «О жилищных отношениях»). Окно голосования считается в блоках Zcash (≈75 с) после публикации реестра.',
    'chair.create': 'Опубликовать на Zcash', 'chair.polls': 'Голосования', 'chair.none': 'Пока нет голосований.',
    'st.announcing': 'публикуется', 'st.registering': 'регистрация', 'st.opening': 'открывается', 'st.voting': 'идёт голосование', 'st.counting': 'подсчёт', 'st.closed': 'итог',
    'step.poll': '1 · Вопрос на Zcash', 'step.reg': '2 · Реестр токенов', 'step.vote': '3 · Тайные бюллетени', 'step.close': '4 · Итог + ключ урны',
    'chair.flats': 'Квартиры, получившие пропуск (кто — видно, какой токен — нет)', 'chair.tokens': 'Сдано анонимных токенов',
    'chair.open': 'Закрыть регистрацию и открыть голосование', 'chair.openHelp': 'Председатель видит, КТО получил пропуск, но не видит, какой токен чей: подпись слепая.',
    'chair.until': 'Голосование до блока', 'chair.now': 'сейчас', 'chair.left': 'осталось блоков',
    'chair.sealed': 'Бюллетени зашифрованы для урны. Ключ урны не загружен на сервер до конца окна — ход голосования не виден никому, включая председателя.',
    'res.valid': 'Действительных бюллетеней', 'res.turnout': 'явка', 'res.quorum': 'Кворум', 'res.yes': 'есть', 'res.no': 'нет', 'res.rejected': 'Отклонено',
    'res.decided': 'Решение принято', 'res.notDecided': 'Решение не принято', 'res.noMajority': 'нет большинства', 'res.noQuorum': 'нет кворума',
    'res.box': 'Ключ просмотра урны (опубликован после закрытия)', 'res.ledger': 'Ключ просмотра журнала ОСИ', 'res.audit': 'Пересчитать самому →',
    'phone.title': 'Телефон собственника (демо)', 'phone.help': 'Выберите квартиру. Секрет создаётся в этом браузере и никуда не отправляется. Голос уходит с демо-кошелька квартиры; в жизни — из своего Zcash-кошелька по ссылке zcash:.',
    'phone.poll': 'Голосование', 'phone.unit': 'Квартира', 'phone.whatServer': 'Что знает председатель',
    'leak.pass': 'что кв. {u} получила пропуск', 'leak.noToken': 'НЕ знает ваш токен и секрет — подпись была слепой', 'leak.noVote': 'НЕ видит ваш голос — он зашифрован для урны',
    'leak.after': 'после закрытия: все видят бюллетени, но не могут связать их с квартирами',
    'ph.noPoll': 'Создайте голосование во вкладке «Председатель».', 'ph.wait': 'Ждём подтверждения в блокчейне…',
    'ph.getPass': 'Получить пропуск на голосование', 'ph.passHelp': 'В жизни председатель сначала проверяет документы на квартиру.',
    'ph.s1': 'Секрет создан на телефоне', 'ph.s2': 'Председатель подписал вслепую', 'ph.s3': 'Токен сдан анонимно', 'ph.s3wait': 'Сдаём токен анонимно через {n} с…',
    'ph.otherPass': 'Квартира уже получила пропуск на другом устройстве.', 'ph.closedReg': 'Регистрация закрыта.',
    'ph.inReg': 'Ваш токен есть в опубликованном реестре', 'ph.notInReg': 'ВАШЕГО ТОКЕНА НЕТ В РЕЕСТРЕ — сообщите ревизионной комиссии',
    'ph.noPass': 'Квартира не регистрировалась в этом голосовании.', 'ph.choose': 'Ваш выбор', 'ph.send': 'Отправить тайный голос',
    'ph.sent': 'Голос отправлен в урну', 'ph.sentHelp': 'Изменить нельзя: считается первый бюллетень. Содержимое увидят только после закрытия, и без привязки к квартире.',
    'ph.own': 'Голосовать из своего кошелька (Zashi, Zingo…)', 'ph.ownHelp': 'Откройте ссылку в кошельке: адрес урны, сумма 0.00001 и бюллетень в зашифрованной памятке.',
    'ph.counted': 'Ваш голос учтён', 'ph.notCounted': 'Ваш бюллетень не найден среди учтённых', 'ph.didNotVote': 'Вы не голосовали. Ваш токен никто не использовал.',
    'ph.again': 'Попробовать проголосовать ещё раз', 'ph.againSent': 'Второй бюллетень отправлен. При подсчёте он будет отклонён: считается только первый.',
    'ph.fake': 'Попробовать вбросить поддельный бюллетень', 'ph.fakeSent': 'Поддельный бюллетень ушёл в урну. При подсчёте он будет отклонён: его токена нет в реестре.',
    'ph.result': 'Итог', 'ph.blocks': 'блоков до конца',
    'audit.title': 'Пересчитать итог самому', 'audit.help': 'Нужны только два опубликованных ключа просмотра. Создаются два новых кошелька только для чтения, сканируют Zcash testnet и пересчитывают все бюллетени.',
    'audit.poll': 'ID голосования', 'audit.ledgerKey': 'Ключ просмотра журнала ОСИ (uview…)', 'audit.boxKey': 'Ключ просмотра урны (uview…)', 'audit.from': 'Сканировать с блока', 'audit.run': 'Проверить',
    'audit.ok': 'Итог честный: всё сходится с блокчейном', 'audit.bad': 'Итог НЕ сходится', 'audit.scanned': 'сканирование',
    footer: 'Прототип для Zcash Build Weekend Kazakhstan · testnet · не для юридически значимых решений',
    'sb.tip': 'Блок', 'sb.balance': 'Баланс председателя', 'sb.ledger': 'Журнал ОСИ',
  },
  kk: {
    tagline: 'Меншік иесінің құпия дауысы, тексерілетін ПИБ қорытындысы — Zcash-та',
    'tab.chair': 'ПИБ төрағасы', 'tab.phone': 'Меншік иесінің телефоны', 'tab.audit': 'Қорытындыны тексеру',
    'chair.new': 'Жаңа дауыс беру', 'f.building': 'Үй', 'f.question': 'Сұрақ', 'f.options': 'Нұсқалар (үтір арқылы, 2–4)',
    'f.units': 'Пәтер саны', 'f.quorum': 'Кворум, %', 'f.window': 'Терезе, блок',
    'chair.newHelp': 'Бір пәтер — бір дауыс. Дауыс беру терезесі тізілім жарияланғаннан кейін Zcash блоктарымен (≈75 с) есептеледі.',
    'chair.create': 'Zcash-та жариялау', 'chair.polls': 'Дауыс берулер', 'chair.none': 'Әзірге дауыс беру жоқ.',
    'st.announcing': 'жариялануда', 'st.registering': 'тіркеу', 'st.opening': 'ашылуда', 'st.voting': 'дауыс беру', 'st.counting': 'санау', 'st.closed': 'қорытынды',
    'step.poll': '1 · Сұрақ Zcash-та', 'step.reg': '2 · Токендер тізілімі', 'step.vote': '3 · Құпия бюллетеньдер', 'step.close': '4 · Қорытынды + урна кілті',
    'chair.flats': 'Рұқсат алған пәтерлер (кім екені көрінеді, токені — жоқ)', 'chair.tokens': 'Анонимді тапсырылған токендер',
    'chair.open': 'Тіркеуді жауып, дауыс беруді ашу', 'chair.openHelp': 'Төраға рұқсатты КІМ алғанын көреді, бірақ қай токен кімдікі екенін білмейді: қолтаңба соқыр.',
    'chair.until': 'Дауыс беру блокқа дейін', 'chair.now': 'қазір', 'chair.left': 'қалған блок',
    'chair.sealed': 'Бюллетеньдер урна үшін шифрланған. Урна кілті терезе біткенше серверге жүктелмейді — барысын ешкім, төраға да көрмейді.',
    'res.valid': 'Жарамды бюллетеньдер', 'res.turnout': 'қатысу', 'res.quorum': 'Кворум', 'res.yes': 'бар', 'res.no': 'жоқ', 'res.rejected': 'Қабылданбады',
    'res.decided': 'Шешім қабылданды', 'res.notDecided': 'Шешім қабылданбады', 'res.noMajority': 'көпшілік жоқ', 'res.noQuorum': 'кворум жоқ',
    'res.box': 'Урнаның қарау кілті (жабылғаннан кейін жарияланды)', 'res.ledger': 'ПИБ журналының қарау кілті', 'res.audit': 'Өзіңіз қайта санаңыз →',
    'phone.title': 'Меншік иесінің телефоны (демо)', 'phone.help': 'Пәтерді таңдаңыз. Құпия осы браузерде жасалады және ешқайда жіберілмейді.',
    'phone.poll': 'Дауыс беру', 'phone.unit': 'Пәтер', 'phone.whatServer': 'Төраға не біледі',
    'leak.pass': '{u}-пәтер рұқсат алғанын', 'leak.noToken': 'Сіздің токен мен құпияңызды БІЛМЕЙДІ — қолтаңба соқыр', 'leak.noVote': 'Дауысыңызды КӨРМЕЙДІ — ол урна үшін шифрланған',
    'leak.after': 'жабылғаннан кейін: бюллетеньдер көрінеді, бірақ пәтерге байланбайды',
    'ph.noPoll': '«Төраға» бетінде дауыс беру жасаңыз.', 'ph.wait': 'Блокчейн растауын күтудеміз…',
    'ph.getPass': 'Дауыс беруге рұқсат алу', 'ph.passHelp': 'Шын өмірде төраға алдымен пәтер құжаттарын тексереді.',
    'ph.s1': 'Құпия телефонда жасалды', 'ph.s2': 'Төраға соқыр қол қойды', 'ph.s3': 'Токен анонимді тапсырылды', 'ph.s3wait': 'Токенді {n} с кейін анонимді тапсырамыз…',
    'ph.otherPass': 'Пәтер рұқсатты басқа құрылғыда алған.', 'ph.closedReg': 'Тіркеу жабық.',
    'ph.inReg': 'Токеніңіз жарияланған тізілімде бар', 'ph.notInReg': 'ТОКЕНІҢІЗ ТІЗІЛІМДЕ ЖОҚ — тексеру комиссиясына хабарлаңыз',
    'ph.noPass': 'Пәтер бұл дауыс беруге тіркелмеген.', 'ph.choose': 'Таңдауыңыз', 'ph.send': 'Құпия дауысты жіберу',
    'ph.sent': 'Дауыс урнаға жіберілді', 'ph.sentHelp': 'Өзгерту мүмкін емес: бірінші бюллетень есептеледі.',
    'ph.own': 'Өз әмиянынан дауыс беру (Zashi, Zingo…)', 'ph.ownHelp': 'Сілтемені әмиянда ашыңыз: урна мекенжайы, 0.00001 сома және шифрланған жазбадағы бюллетень.',
    'ph.counted': 'Дауысыңыз есептелді', 'ph.notCounted': 'Бюллетеніңіз есептелгендердің арасында жоқ', 'ph.didNotVote': 'Сіз дауыс бермедіңіз. Токеніңізді ешкім қолданбады.',
    'ph.again': 'Қайта дауыс беріп көру', 'ph.againSent': 'Екінші бюллетень жіберілді. Санау кезінде қабылданбайды: тек біріншісі есептеледі.',
    'ph.fake': 'Жалған бюллетень салып көру', 'ph.fakeSent': 'Жалған бюллетень урнаға кетті. Санау кезінде қабылданбайды: оның токені тізілімде жоқ.',
    'ph.result': 'Қорытынды', 'ph.blocks': 'блок қалды',
    'audit.title': 'Қорытындыны өзіңіз қайта санаңыз', 'audit.help': 'Тек екі жарияланған қарау кілті керек. Тек оқуға арналған екі жаңа әмиян Zcash testnet-ті сканерлеп, бюллетеньдерді қайта санайды.',
    'audit.poll': 'Дауыс беру ID', 'audit.ledgerKey': 'ПИБ журналының қарау кілті (uview…)', 'audit.boxKey': 'Урнаның қарау кілті (uview…)', 'audit.from': 'Сканерлеу басталатын блок', 'audit.run': 'Тексеру',
    'audit.ok': 'Қорытынды адал: бәрі блокчейнмен сәйкес', 'audit.bad': 'Қорытынды СӘЙКЕС ЕМЕС', 'audit.scanned': 'сканерлеу',
    footer: 'Zcash Build Weekend Kazakhstan прототипі · testnet · заңды шешімдер үшін емес',
    'sb.tip': 'Блок', 'sb.balance': 'Төраға балансы', 'sb.ledger': 'ПИБ журналы',
  },
  en: {
    tagline: "An owner's secret vote and a checkable result for apartment associations, on Zcash",
    'tab.chair': 'OSI chair', 'tab.phone': "Owner's phone", 'tab.audit': 'Check the result',
    'chair.new': 'New poll', 'f.building': 'Building', 'f.question': 'Question', 'f.options': 'Options (comma separated, 2–4)',
    'f.units': 'Apartments', 'f.quorum': 'Quorum, %', 'f.window': 'Window, blocks',
    'chair.newHelp': 'One vote per apartment (Kazakhstan Housing Law, art. 42). The voting window counts Zcash blocks (≈75 s) after the register is published.',
    'chair.create': 'Publish on Zcash', 'chair.polls': 'Polls', 'chair.none': 'No polls yet.',
    'st.announcing': 'publishing', 'st.registering': 'registration', 'st.opening': 'opening', 'st.voting': 'voting', 'st.counting': 'counting', 'st.closed': 'result',
    'step.poll': '1 · Question on Zcash', 'step.reg': '2 · Token register', 'step.vote': '3 · Secret ballots', 'step.close': '4 · Result + box key',
    'chair.flats': 'Apartments that got a pass (who is public, which token is not)', 'chair.tokens': 'Anonymous tokens handed in',
    'chair.open': 'Close registration and open voting', 'chair.openHelp': 'The chair sees WHO got a pass but not which token is whose: the signature is blind.',
    'chair.until': 'Voting until block', 'chair.now': 'now', 'chair.left': 'blocks left',
    'chair.sealed': 'Ballots are encrypted to the ballot box. Its viewing key is not loaded on the server until the window ends: nobody, the chair included, sees the vote as it goes.',
    'res.valid': 'Valid ballots', 'res.turnout': 'turnout', 'res.quorum': 'Quorum', 'res.yes': 'yes', 'res.no': 'no', 'res.rejected': 'Rejected',
    'res.decided': 'Decision made', 'res.notDecided': 'No decision', 'res.noMajority': 'no majority', 'res.noQuorum': 'no quorum',
    'res.box': 'Ballot box viewing key (published at the close)', 'res.ledger': 'OSI ledger viewing key', 'res.audit': 'Recount it yourself →',
    'phone.title': "Owner's phone (demo)", 'phone.help': "Pick an apartment. The secret is made in this browser and never sent anywhere. The vote goes out from the apartment's demo wallet; in real life from your own Zcash wallet via a zcash: link.",
    'phone.poll': 'Poll', 'phone.unit': 'Apartment', 'phone.whatServer': 'What the chair knows',
    'leak.pass': 'that apt. {u} got a pass', 'leak.noToken': 'NOT your token or secret: the signature was blind', 'leak.noVote': 'NOT your vote: it is encrypted to the ballot box',
    'leak.after': 'after the close: everyone sees the ballots, but cannot link them to apartments',
    'ph.noPoll': 'Create a poll in the "OSI chair" tab.', 'ph.wait': 'Waiting for the block…',
    'ph.getPass': 'Get my voting pass', 'ph.passHelp': 'In real life the chair checks the ownership papers first.',
    'ph.s1': 'Secret made on this phone', 'ph.s2': 'Chair signed it blind', 'ph.s3': 'Token handed in anonymously', 'ph.s3wait': 'Handing in the token anonymously in {n} s…',
    'ph.otherPass': 'This apartment already got its pass on another device.', 'ph.closedReg': 'Registration is closed.',
    'ph.inReg': 'Your token is in the published register', 'ph.notInReg': 'YOUR TOKEN IS NOT IN THE REGISTER: tell the audit commission',
    'ph.noPass': 'This apartment did not register for this poll.', 'ph.choose': 'Your choice', 'ph.send': 'Send my secret vote',
    'ph.sent': 'Your vote is in the ballot box', 'ph.sentHelp': 'It cannot be changed: the first ballot counts. Its content shows only after the close, and not tied to your apartment.',
    'ph.own': 'Vote from your own wallet (Zashi, Zingo…)', 'ph.ownHelp': 'Open the link in a wallet: box address, 0.00001 and the ballot in the encrypted memo.',
    'ph.counted': 'Your vote was counted', 'ph.notCounted': 'Your ballot is not among the counted ones', 'ph.didNotVote': 'You did not vote. Nobody used your token.',
    'ph.again': 'Try to vote a second time', 'ph.againSent': 'Second ballot sent. The count will reject it: only the first one counts.',
    'ph.fake': 'Try to stuff a forged ballot', 'ph.fakeSent': 'Forged ballot sent to the box. The count will reject it: its token is not in the register.',
    'ph.result': 'Result', 'ph.blocks': 'blocks left',
    'audit.title': 'Recount the result yourself', 'audit.help': 'All you need are the two published viewing keys. Two fresh view-only wallets scan Zcash testnet and recount every ballot.',
    'audit.poll': 'Poll ID', 'audit.ledgerKey': 'OSI ledger viewing key (uview…)', 'audit.boxKey': 'Ballot box viewing key (uview…)', 'audit.from': 'Scan from block', 'audit.run': 'Check',
    'audit.ok': 'Honest result: everything matches the chain', 'audit.bad': 'The result does NOT match', 'audit.scanned': 'scan',
    footer: 'Prototype for Zcash Build Weekend Kazakhstan · testnet · not for legally binding decisions',
    'sb.tip': 'Block', 'sb.balance': 'Chair balance', 'sb.ledger': 'OSI ledger',
  },
};
let lang = localStorage.getItem('dauys:lang') || 'ru';
const t = (k, vars = {}) => (T[lang][k] ?? T.en[k] ?? k).replace(/\{(\w+)\}/g, (_, v) => vars[v]);
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = (s, n = 10) => (s ? `${s.slice(0, n)}…${s.slice(-6)}` : '');

async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { 'content-type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}

let status = null; let polls = []; let selected = localStorage.getItem('dauys:selected');

// ---------- language & tabs ----------
function applyLang() {
  document.documentElement.lang = lang === 'kk' ? 'kk' : lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('.lang button').forEach((b) => b.classList.toggle('on', b.dataset.lang === lang));
  renderAll();
}
document.querySelectorAll('.lang button').forEach((b) => b.onclick = () => { lang = b.dataset.lang; localStorage.setItem('dauys:lang', lang); applyLang(); });
function showTab(name) {
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('on', s.id === `tab-${name}`));
  location.hash = name;
  renderAll();
}
document.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => showTab(b.dataset.tab));

// ---------- status ----------
function renderStatus() {
  if (!status) { $('#statusbar').innerHTML = '<span><span class="dot off"></span>…</span>'; return; }
  $('#statusbar').innerHTML = `
    <span><span class="dot"></span>Zcash testnet · ${t('sb.tip')} <b>${status.tip}</b></span>
    <span>${t('sb.balance')} <b>${status.chair.balance?.total ?? '…'} TAZ</b></span>
    <span>${t('sb.ledger')} <b class="mono">${short(status.ledger.address, 14)}</b></span>`;
}

// ---------- chair ----------
$('#newpoll').onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target); const btn = $('button[type=submit]', e.target);
  btn.disabled = true; $('#newpollErr').textContent = '';
  try {
    const rec = await api('/api/polls', { method: 'POST', body: {
      building: f.get('building'), question: f.get('question'), options: String(f.get('options')).split(',').map((s) => s.trim()).filter(Boolean),
      units: Number(f.get('units')), quorum: Number(f.get('quorum')), window: Number(f.get('window')),
    } });
    selected = rec.poll.pollId; localStorage.setItem('dauys:selected', selected);
    await refresh();
  } catch (err) { $('#newpollErr').textContent = err.message; } finally { btn.disabled = false; }
};

const busy = (s) => ['announcing', 'opening', 'counting'].includes(s);
function renderPolls() {
  const el = $('#polls');
  if (!polls.length) { el.innerHTML = `<p class="muted">${t('chair.none')}</p>`; return; }
  el.innerHTML = polls.map((p) => `<div class="pollrow ${p.poll.pollId === selected ? 'on' : ''}" data-id="${p.poll.pollId}">
    <span><b>${esc(p.poll.question)}</b><br><span class="small muted">${esc(p.poll.building)} · <span class="mono">${p.poll.pollId}</span></span></span>
    <span class="pill ${p.state} ${busy(p.state) ? 'busy' : ''}">${t(`st.${p.state}`)}</span></div>`).join('');
  el.querySelectorAll('.pollrow').forEach((r) => r.onclick = () => { selected = r.dataset.id; localStorage.setItem('dauys:selected', selected); renderAll(); });
}

function txLink(txid) { return txid ? `<a class="mono" target="_blank" rel="noopener" href="${status?.explorer ?? ''}${txid}">${short(txid, 8)}</a>` : ''; }

function resultHtml(p) {
  const tl = p.tally; const max = Math.max(1, ...tl.counts);
  const verdict = tl.winner != null ? `✅ ${t('res.decided')}: «${esc(p.poll.options[tl.winner])}»`
    : `⛔ ${t('res.notDecided')} (${tl.quorumMet ? t('res.noMajority') : t('res.noQuorum')})`;
  return `<div class="verdictline">${verdict}</div>
    <div class="bars">${p.poll.options.map((o, i) => `<div class="bar ${tl.winner === i ? 'win' : ''}"><span>${esc(o)}</span><span class="track"><span class="fill" style="width:${(100 * tl.counts[i]) / max}%"></span></span><b>${tl.counts[i]}</b></div>`).join('')}</div>
    <p class="small muted">${t('res.valid')}: <b>${tl.valid}</b> / ${p.poll.units} · ${t('res.turnout')} ${tl.turnoutPct.toFixed(0)}% · ${t('res.quorum')} ${p.poll.quorum}%: <b>${tl.quorumMet ? t('res.yes') : t('res.no')}</b> · ${t('res.rejected')}: ${tl.rejected.length}</p>`;
}

function renderPoll() {
  const el = $('#poll'); const p = polls.find((x) => x.poll.pollId === selected);
  if (!p) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const order = ['announcing', 'registering', 'opening', 'voting', 'counting', 'closed'];
  const at = order.indexOf(p.state);
  const cls = (from, to) => (at > to ? 'done' : at >= from ? 'now' : '');
  const flats = Array.from({ length: p.poll.units }, (_, i) => `<div class="flat ${p.passes.includes(i + 1) ? 'pass' : ''}">${i + 1}</div>`).join('');
  const left = p.heights.deadline ? Math.max(0, p.heights.deadline - p.tip) : null;
  el.innerHTML = `
    <div class="row" style="justify-content:space-between"><h2>${esc(p.poll.question)}</h2><span class="pill ${p.state} ${busy(p.state) ? 'busy' : ''}">${t(`st.${p.state}`)}</span></div>
    <p class="muted small">${esc(p.poll.building)} · ID <span class="mono">${p.poll.pollId}</span> · ${p.poll.options.map(esc).join(' / ')} · ${t('f.quorum')} ${p.poll.quorum} · ${t('f.window')} ${p.poll.window}</p>
    <div class="steps">
      <div class="step ${cls(0, 0)}"><b>${t('step.poll')}</b><span class="small">${txLink(p.tx.poll)} ${p.heights.poll ? `#${p.heights.poll}` : ''}</span></div>
      <div class="step ${cls(1, 2)}"><b>${t('step.reg')}</b><span class="small">${txLink(p.tx.register)} ${p.heights.register ? `#${p.heights.register}` : ''}</span></div>
      <div class="step ${cls(3, 3)}"><b>${t('step.vote')}</b><span class="small">${p.heights.deadline ? `→ #${p.heights.deadline}` : ''}</span></div>
      <div class="step ${cls(4, 5)}"><b>${t('step.close')}</b><span class="small">${txLink(p.tx.close)} ${p.heights.close ? `#${p.heights.close}` : ''}</span></div>
    </div>
    ${p.error ? `<p class="err">⚠ ${esc(p.error)}</p>` : ''}
    <h3>${t('chair.flats')}</h3><div class="flats">${flats}</div>
    <p>${t('chair.tokens')}: <b>${p.tokenCount}</b> / ${p.passCount}</p>
    ${p.state === 'registering' ? `<p class="muted small">${t('chair.openHelp')}</p><button class="primary" id="openBtn" ${p.tokenCount && p.tokenCount === p.passCount ? '' : 'disabled'}>${t('chair.open')}</button>` : ''}
    ${p.state === 'voting' ? `<div class="banner info">🔒 ${t('chair.sealed')}</div><p>${t('chair.until')} <b>${p.heights.deadline}</b> · ${t('chair.now')} ${p.tip} · ${t('chair.left')}: <b>${left}</b></p>` : ''}
    ${p.state === 'closed' ? `${resultHtml(p)}
      <dl class="kv"><dt>${t('res.ledger')}</dt><dd class="mono">${esc(status?.ledger.viewingKey ?? '')}</dd><dt>${t('res.box')}</dt><dd class="mono">${esc(p.boxKey)}</dd></dl>
      <button class="ghost" id="toAudit" style="margin-top:.8rem">${t('res.audit')}</button>` : ''}`;
  const ob = $('#openBtn'); if (ob) ob.onclick = async () => { ob.disabled = true; try { await api(`/api/polls/${p.poll.pollId}/open`, { method: 'POST', body: {} }); await refresh(); } catch (e) { alert(e.message); ob.disabled = false; } };
  const ta = $('#toAudit'); if (ta) ta.onclick = () => { fillAudit(p); showTab('audit'); };
}

// ---------- owner phone ----------
const store = {
  key: (id, u) => `dauys:${id}:${u}`,
  get(id, u) { try { return JSON.parse(localStorage.getItem(this.key(id, u))) ?? null; } catch { return null; } },
  set(id, u, v) { localStorage.setItem(this.key(id, u), JSON.stringify(v)); },
};
let phoneMsg = ''; let ownOpen = false;
function phonePoll() { return polls.find((x) => x.poll.pollId === $('#phonePoll').value); }
function phoneUnit() { return Number($('#phoneUnit').value || 1); }

function renderPhoneSelectors() {
  const ps = $('#phonePoll'); const keep = ps.value || selected;
  ps.innerHTML = polls.map((p) => `<option value="${p.poll.pollId}">${esc(p.poll.question.slice(0, 50))} (${t(`st.${p.state}`)})</option>`).join('');
  if (polls.some((p) => p.poll.pollId === keep)) ps.value = keep;
  const us = $('#phoneUnit'); const ku = us.value || '1';
  const n = Math.min(status?.owners ?? 6, phonePoll()?.poll.units ?? 6);
  us.innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
  us.value = Number(ku) <= n ? ku : '1';
}
$('#phonePoll').onchange = () => { phoneMsg = ''; renderPhone(); };
$('#phoneUnit').onchange = () => { phoneMsg = ''; renderPhone(); };

async function getPass(p, unit) {
  const id = p.poll.pollId;
  const k = randomSecret(); const token = tokenOf(id, k);
  const s = { k: b64u.enc(k), token: b64u.enc(token), step: 1 };
  store.set(id, unit, s); renderPhone();
  const pub = decodePub(p.pub);
  const { blinded, r } = blind(pub, id, token);
  const { blindSig } = await api(`/api/polls/${id}/pass`, { method: 'POST', body: { unit, blinded: encodeInt(blinded, pub) } });
  const sig = unblind(pub, id, token, decodeInt(blindSig), r);
  Object.assign(s, { sig: encodeInt(sig, pub), step: 2 }); store.set(id, unit, s); renderPhone();
  // Hand the token in later and without the apartment number, so timing does not link them.
  const wait = 4 + Math.floor(Math.random() * 5);
  for (let n = wait; n > 0; n--) { phoneMsg = t('ph.s3wait', { n }); renderPhone(); await new Promise((res) => setTimeout(res, 1000)); }
  phoneMsg = '';
  await api(`/api/polls/${id}/enroll`, { method: 'POST', body: { token: s.token, sig: s.sig } });
  s.step = 3; store.set(id, unit, s);
  await refresh();
}

function ballotMemo(p, s, choice) {
  const leaves = p.register.leaves.map(b64u.dec);
  const token = b64u.dec(s.token);
  const { index, proof } = ballotProof(leaves, token);
  return memo.ballot(p.poll.pollId, b64u.dec(s.k), choice, index, proof);
}
function zip321(address, text) {
  return `zcash:${address}?amount=0.00001&memo=${b64u.enc(new TextEncoder().encode(text))}`;
}

function renderPhone() {
  const el = $('#phone'); const p = phonePoll(); const unit = phoneUnit();
  $('#phoneLeak').innerHTML = `<li>✔ ${t('leak.pass', { u: unit })}</li><li>✘ ${t('leak.noToken')}</li><li>✘ ${t('leak.noVote')}</li><li>⏱ ${t('leak.after')}</li>`;
  if (!p) { el.innerHTML = `<p class="muted">${t('ph.noPoll')}</p>`; return; }
  const id = p.poll.pollId; const s = store.get(id, unit);
  const head = `<p class="small muted">${esc(p.poll.building)} · ${t('phone.unit')} ${unit}</p><div class="q">${esc(p.poll.question)}</div>`;
  const ticks = s ? `<ul class="tick">
      <li><span class="ok">✓</span>${t('ph.s1')}</li>
      <li><span class="${s.step >= 2 ? 'ok' : 'wait'}">${s.step >= 2 ? '✓' : '…'}</span>${t('ph.s2')}</li>
      <li><span class="${s.step >= 3 ? 'ok' : 'wait'}">${s.step >= 3 ? '✓' : '…'}</span>${s.step >= 3 ? t('ph.s3') : (phoneMsg || t('ph.s3'))}</li></ul>` : '';
  let body = '';
  if (p.state === 'announcing') body = `<div class="banner info">⏳ ${t('ph.wait')}</div>`;
  else if (p.state === 'registering') {
    if (!s && p.passes.includes(unit)) body = `<div class="banner bad">${t('ph.otherPass')}</div>`;
    else if (!s) body = `<p class="small muted">${t('ph.passHelp')}</p><button class="primary" id="passBtn">🪪 ${t('ph.getPass')}</button>`;
    else body = ticks;
  } else if (!s || s.step < 3) {
    body = `<div class="banner info">${t('ph.noPass')}</div>`;
    if (p.state === 'voting') {
      const fake = store.get(id, `fake${unit}`);
      body += fake ? `<div class="banner bad">🚫 ${t('ph.fakeSent')}</div><p class="small">tx ${txLink(fake.txid)}</p>` : `<button class="ghost" id="fakeBtn">🕵️ ${t('ph.fake')}</button>`;
    }
  } else {
    const leaves = p.register?.leaves ?? [];
    const inReg = leaves.includes(s.token);
    const regLine = p.register ? `<div class="banner ${inReg ? 'ok' : 'bad'}">${inReg ? '✓' : '⚠'} ${t(inReg ? 'ph.inReg' : 'ph.notInReg')}</div>` : `<div class="banner info">⏳ ${t('ph.wait')}</div>`;
    if (p.state === 'voting' && inReg && !s.voted) {
      const left = Math.max(0, p.heights.deadline - p.tip);
      body = `${regLine}<h3>${t('ph.choose')} · ${left} ${t('ph.blocks')}</h3>
        ${p.poll.options.map((o, i) => `<button class="opt ${s.choice === i ? 'chosen' : ''}" data-i="${i}">${esc(o)}</button>`).join('')}
        <button class="primary" id="voteBtn" ${s.choice == null ? 'disabled' : ''}>🔒 ${t('ph.send')}</button>
        ${s.choice != null ? `<details id="ownWallet" ${ownOpen ? 'open' : ''}><summary>${t('ph.own')}</summary><p class="small muted">${t('ph.ownHelp')}</p><div class="copy"><input readonly value="${esc(zip321(p.box.address, ballotMemo(p, s, s.choice)))}"><button id="copyUri">⧉</button></div></details>` : ''}`;
    } else if (p.state === 'voting' || p.state === 'counting' || (p.state === 'opening')) {
      body = `${regLine}${s.voted ? `<div class="big-ok">🗳️</div><p style="text-align:center"><b>${t('ph.sent')}</b></p><p class="small muted">${t('ph.sentHelp')}</p><p class="small">tx ${txLink(s.voted.txid)}</p>
        ${s.again ? `<div class="banner bad">🚫 ${t('ph.againSent')}</div>` : p.state === 'voting' ? `<button class="ghost" id="againBtn">🔁 ${t('ph.again')}</button>` : ''}` : `<div class="banner info">⏳ ${t('ph.wait')}</div>`}`;
    } else if (p.state === 'closed') {
      const nul = hex(b64u.dec(s.token)).slice(0, 16);
      const hit = p.tally.accepted.find((a) => a.nullifier === nul);
      const mine = hit ? `<div class="banner ok">✓ ${t('ph.counted')}: «${esc(p.poll.options[hit.choice])}» · ${txLink(hit.txid)}</div>`
        : s.voted ? `<div class="banner bad">⚠ ${t('ph.notCounted')}</div>` : `<div class="banner info">${t('ph.didNotVote')}</div>`;
      body = `${mine}<h3>${t('ph.result')}</h3>${resultHtml(p)}`;
    }
  }
  el.innerHTML = `<h2>🗳️ Dauys</h2>${head}${body}${phoneMsg && p.state !== 'registering' ? `<p class="err">${esc(phoneMsg)}</p>` : ''}`;
  const pb = $('#passBtn'); if (pb) pb.onclick = async () => { pb.disabled = true; try { await getPass(p, unit); } catch (e) { phoneMsg = e.message; renderPhone(); } };
  el.querySelectorAll('.opt').forEach((b) => b.onclick = () => { s.choice = Number(b.dataset.i); store.set(id, unit, s); renderPhone(); });
  const ow = $('#ownWallet'); if (ow) ow.ontoggle = () => { ownOpen = ow.open; };
  const cu = $('#copyUri'); if (cu) cu.onclick = () => navigator.clipboard?.writeText(cu.previousElementSibling.value);
  const ab = $('#againBtn'); if (ab) ab.onclick = async () => {
    ab.disabled = true;
    try {
      const other = (s.choice + 1) % p.poll.options.length;
      const { txid } = await api(`/api/owners/${unit}/send`, { method: 'POST', body: { pollId: id, memo: ballotMemo(p, s, other) } });
      s.again = { txid, choice: other }; store.set(id, unit, s); renderPhone();
    } catch (e) { phoneMsg = e.message; renderPhone(); }
  };
  const fb = $('#fakeBtn'); if (fb) fb.onclick = async () => {
    fb.disabled = true;
    try {
      const depth = Math.max(0, Math.ceil(Math.log2(Math.max(1, p.register.count))));
      const fakeMemo = memo.ballot(id, randomSecret(), 0, 0, Array.from({ length: depth }, () => randomSecret()));
      const { txid } = await api(`/api/owners/${unit}/send`, { method: 'POST', body: { pollId: id, memo: fakeMemo } });
      store.set(id, `fake${unit}`, { txid }); renderPhone();
    } catch (e) { phoneMsg = e.message; renderPhone(); }
  };
  const vb = $('#voteBtn'); if (vb) vb.onclick = async () => {
    vb.disabled = true;
    try {
      const { txid } = await api(`/api/owners/${unit}/send`, { method: 'POST', body: { pollId: id, memo: ballotMemo(p, s, s.choice) } });
      s.voted = { txid, at: Date.now() }; store.set(id, unit, s); phoneMsg = ''; renderPhone();
    } catch (e) { phoneMsg = e.message; vb.disabled = false; renderPhone(); }
  };
}

async function renderWallet() {
  try {
    const w = await api(`/api/owners/${phoneUnit()}`);
    $('#phoneWallet').innerHTML = `demo wallet <span class="mono">${short(w.address, 12)}</span> · ${w.balance?.total ?? '…'} TAZ`;
  } catch { $('#phoneWallet').textContent = ''; }
}

// ---------- audit ----------
function fillAudit(p) {
  const f = $('#auditForm');
  f.pollId.value = p.poll.pollId;
  f.ledgerKey.value = status?.ledger.viewingKey ?? '';
  f.boxKey.value = p.boxKey ?? '';
  f.from.value = p.box.birthdayHeight;
}
$('#auditForm').onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target); const btn = $('button[type=submit]', e.target);
  btn.disabled = true; $('#auditErr').textContent = ''; $('#auditOut').innerHTML = `<p class="muted">⏳ ${t('audit.scanned')}…</p>`;
  try {
    const a = await api('/api/audit', { method: 'POST', body: Object.fromEntries(f) });
    const r = a.result;
    $('#auditOut').innerHTML = `<ul class="checks">${a.checks.map((c) => `<li><span class="${c.ok ? 'ok' : 'bad'}">${c.ok ? '✓' : '✗'}</span><span><b>${esc(c.id)}</b> · ${esc(c.detail)}</span></li>`).join('')}</ul>
      ${r ? `<p class="small muted">${r.poll.options.map((o, i) => `${esc(o)}: <b>${r.counts[i]}</b>`).join(' · ')} · ${t('res.valid')}: ${r.valid} · ${t('res.rejected')}: ${r.rejected.length}</p>` : ''}
      <div class="verdict ${a.ok ? 'ok' : 'bad'}">${a.ok ? '✅' : '❌'} ${t(a.ok ? 'audit.ok' : 'audit.bad')}</div>
      <p class="small muted">${t('audit.scanned')}: ${(a.scannedMs / 1000).toFixed(1)} s</p>`;
  } catch (err) { $('#auditOut').innerHTML = ''; $('#auditErr').textContent = err.message; } finally { btn.disabled = false; }
};

// ---------- loop ----------
function renderAll() {
  renderStatus(); renderPolls(); renderPoll(); renderPhoneSelectors(); renderPhone();
}
async function refresh() {
  try {
    [status, polls] = await Promise.all([api('/api/status'), api('/api/polls')]);
    if (!selected && polls[0]) selected = polls[0].poll.pollId;
  } catch { /* keep last */ }
  renderAll();
  if ($('#tab-phone').classList.contains('on')) renderWallet();
}
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (['chair', 'phone', 'audit'].includes(h)) showTab(h); });
const startTab = location.hash.slice(1);
if (['chair', 'phone', 'audit'].includes(startTab)) showTab(startTab);
applyLang();
refresh();
setInterval(refresh, 5000);
