import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import type { Express } from 'express';

// 這幾個環境變數必須在動態載入 ./app（連帶初始化 ./db）之前設好，
// 所以刻意在 before() 中用 await import(...)，避免靜態 import 被提升到最上面執行。
const dbPath = path.join(os.tmpdir(), `sm-test-${process.pid}-${Math.random().toString(36).slice(2)}.db`);
process.env.DB_PATH = dbPath;
process.env.APP_USERNAME = 'admin';
process.env.APP_PASSWORD = 'testpass';
process.env.TELEGRAM_BOT_TOKEN = 'test-bot-token';

// Telegram bot 的送訊息/getMe 都是真的打 api.telegram.org，測試環境沒有真的 bot，
// 攔截這些呼叫回傳假資料，讓綁定/提醒流程可以在不連網路的情況下測試。
// telegramSendCalls 記錄每次 sendMessage 實際帶的 chat_id/text，讓測試可以驗證
// 「不同群組的成員有沒有真的送到各自的 chat_id，而不是送錯人」。
const telegramSendCalls: { chat_id: string; text: string }[] = [];
const realFetch = global.fetch;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(global as any).fetch = async (url: any, options: any) => {
  const urlStr = String(url);
  if (urlStr.includes('api.telegram.org')) {
    if (urlStr.includes('/getMe')) {
      return { ok: true, json: async () => ({ ok: true, result: { username: 'test_bot' } }) } as any;
    }
    if (urlStr.includes('/sendMessage') && options?.body) {
      try {
        const body = JSON.parse(options.body);
        telegramSendCalls.push({ chat_id: String(body.chat_id), text: String(body.text) });
      } catch {
        // ignore malformed body in test double
      }
    }
    return { ok: true, json: async () => ({ ok: true, result: { message_id: 1 } }) } as any;
  }
  return realFetch(url, options);
};

let app: Express;
let runSync: typeof import('./routes/sync').runSync;
let handleTelegramUpdate: typeof import('./lib/telegramBot').handleTelegramUpdate;
let runReminderCheck: typeof import('./reminders').runReminderCheck;
let request: typeof import('supertest');
let db: typeof import('./db').db;
let convertToHKD: typeof import('./lib/currency').convertToHKD;
const AUTH: [string, string] = ['admin', 'testpass'];

before(async () => {
  const [appMod, syncMod, botMod, remMod, stMod, dbMod, currMod] = await Promise.all([
    import('./app'),
    import('./routes/sync'),
    import('./lib/telegramBot'),
    import('./reminders'),
    import('supertest'),
    import('./db'),
    import('./lib/currency'),
  ]);
  app = appMod.createApp();
  runSync = syncMod.runSync;
  handleTelegramUpdate = botMod.handleTelegramUpdate;
  runReminderCheck = remMod.runReminderCheck;
  request = stMod.default;
  db = dbMod.db;
  convertToHKD = currMod.convertToHKD;
});

after(() => {
  (global as any).fetch = realFetch;
  for (const suffix of ['', '-wal', '-shm']) {
    fs.rmSync(dbPath + suffix, { force: true });
  }
});

test('health check 不需要認證', async () => {
  const res = await request(app).get('/health');
  assert.equal(res.status, 200);
});

test('API 沒帶密碼要擋下來(401)', async () => {
  const res = await request(app).get('/api/accounts');
  assert.equal(res.status, 401);
});

test('API 帶正確密碼可以正常存取', async () => {
  const res = await request(app).get('/api/accounts').auth(...AUTH);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, []);
});

test('登入帳密錯誤要回 401', async () => {
  const res = await request(app).post('/api/auth/login').send({ username: 'admin', password: 'wrong' });
  assert.equal(res.status, 401);
});

test('/api/auth/me 沒登入時回 authenticated=false', async () => {
  const res = await request(app).get('/api/auth/me');
  assert.equal(res.status, 200);
  assert.equal(res.body.authenticated, false);
});

test('網頁表單登入成功後,靠 session cookie 就能存取 API,登出後失效', async () => {
  const agent = request.agent(app);

  const loginRes = await agent.post('/api/auth/login').send({ username: 'admin', password: 'testpass' });
  assert.equal(loginRes.status, 200);

  const meRes = await agent.get('/api/auth/me');
  assert.equal(meRes.body.authenticated, true);

  // 不帶 Basic Auth header，純靠 cookie 也要能存取
  const apiRes = await agent.get('/api/accounts');
  assert.equal(apiRes.status, 200);

  const logoutRes = await agent.post('/api/auth/logout');
  assert.equal(logoutRes.status, 200);

  const afterLogout = await agent.get('/api/accounts');
  assert.equal(afterLogout.status, 401);
});

test('訂閱的貨幣必須跟帳號地區一致，不一致要擋下來', async () => {
  const accRes = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'currency-test@icloud.com', currency: 'HKD', balance: 0 });
  assert.equal(accRes.status, 201);

  const svcRes = await request(app).post('/api/services').auth(...AUTH)
    .send({ name: 'Mismatch Service', base_price: 10, currency: 'TRY', cycle: 'monthly' });
  assert.equal(svcRes.status, 201);

  const subRes = await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({ account_id: accRes.body.id, service_id: svcRes.body.id, group_name: 'test' });
  assert.equal(subRes.status, 400);
  assert.match(subRes.body.error, /貨幣不符/);
});

test('刪除仍有訂閱的帳號要回友善錯誤，而不是外鍵錯誤', async () => {
  const accRes = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'delete-test@icloud.com', currency: 'HKD', balance: 0 });
  const svcRes = await request(app).post('/api/services').auth(...AUTH)
    .send({ name: 'Delete Test Service', base_price: 10, currency: 'HKD', cycle: 'monthly' });
  const subRes = await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({ account_id: accRes.body.id, service_id: svcRes.body.id, group_name: 'test' });
  assert.equal(subRes.status, 201);

  const delRes = await request(app).delete(`/api/accounts?id=${accRes.body.id}`).auth(...AUTH);
  assert.equal(delRes.status, 400);
  assert.match(delRes.body.error, /無法刪除帳號/);
});

test('訂閱可以關聯 Telegram 群組，群組的關聯帳號數要更新', async () => {
  const accRes = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'tg-link-test@icloud.com', currency: 'HKD', balance: 0 });
  const svcRes = await request(app).post('/api/services').auth(...AUTH)
    .send({ name: 'TG Link Service', base_price: 10, currency: 'HKD', cycle: 'monthly' });
  const groupRes = await request(app).post('/api/telegram-groups').auth(...AUTH)
    .send({ name: 'Test Group', billing_cycle_type: 'monthly', start_date: '2026-01-01' });
  assert.equal(groupRes.status, 201);

  const beforeList = await request(app).get('/api/telegram-groups').auth(...AUTH);
  const beforeGroup = beforeList.body.find((g: any) => g.id === groupRes.body.id);
  assert.equal(beforeGroup.account_count, 0);

  const subRes = await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({
      account_id: accRes.body.id,
      service_id: svcRes.body.id,
      telegram_group_id: groupRes.body.id,
      group_name: 'test',
    });
  assert.equal(subRes.status, 201);

  const afterList = await request(app).get('/api/telegram-groups').auth(...AUTH);
  const afterGroup = afterList.body.find((g: any) => g.id === groupRes.body.id);
  assert.equal(afterGroup.account_count, 1);
});

test('新增 Telegram 群組沒填開始收款日期要擋下來', async () => {
  const res = await request(app).post('/api/telegram-groups').auth(...AUTH)
    .send({ name: 'No Start Date Group', billing_cycle_type: 'monthly' });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /start_date/);
});

test('編輯帳號不能透過 PUT 直接改餘額，只有「調整餘額」流程可以改', async () => {
  const accRes = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'no-balance-edit@icloud.com', currency: 'HKD', balance: 50 });
  assert.equal(accRes.status, 201);

  const putRes = await request(app).put('/api/accounts').auth(...AUTH)
    .send({ id: accRes.body.id, apple_id: 'no-balance-edit@icloud.com', currency: 'HKD', balance: 99999 });
  assert.equal(putRes.status, 200);

  const listRes = await request(app).get('/api/accounts').auth(...AUTH);
  const acc = listRes.body.find((a: any) => a.id === accRes.body.id);
  assert.equal(acc.balance, 50);

  const adjustRes = await request(app).patch(`/api/accounts/${accRes.body.id}/balance`).auth(...AUTH)
    .send({ adjustment_amount: 10, reason: '測試調整', operator: 'tester' });
  assert.equal(adjustRes.status, 200);
  assert.equal(adjustRes.body.new_balance, 60);
});

test('同一天重複執行 sync 不會對同一筆訂閱重複扣款', async () => {
  const accRes = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'sync-idem@icloud.com', currency: 'HKD', balance: 1000 });
  const svcRes = await request(app).post('/api/services').auth(...AUTH)
    .send({ name: 'Idempotent Service', base_price: 100, currency: 'HKD', cycle: 'monthly' });
  const subRes = await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({ account_id: accRes.body.id, service_id: svcRes.body.id, group_name: 'test' });
  assert.equal(subRes.status, 201);

  await runSync();
  const afterFirst = await request(app).get('/api/accounts').auth(...AUTH);
  const balanceAfterFirst = afterFirst.body.find((a: any) => a.id === accRes.body.id).balance;
  assert.equal(balanceAfterFirst, 900);

  await runSync();
  const afterSecond = await request(app).get('/api/accounts').auth(...AUTH);
  const balanceAfterSecond = afterSecond.body.find((a: any) => a.id === accRes.body.id).balance;
  assert.equal(balanceAfterSecond, 900);
});

test('新增服務時 cycle/currency/base_price 不合法要擋下來', async () => {
  const res = await request(app).post('/api/services').auth(...AUTH)
    .send({ name: 'Weekly Service', base_price: 10, currency: 'HKD', cycle: 'weekly' });
  assert.equal(res.status, 400);
});

test('刪除仍有成員的訂閱要擋下來', async () => {
  const accRes = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'sub-del-member@icloud.com', currency: 'HKD', balance: 0 });
  const svcRes = await request(app).post('/api/services').auth(...AUTH)
    .send({ name: 'Sub Delete Member Service', base_price: 10, currency: 'HKD', cycle: 'monthly' });
  const subRes = await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({ account_id: accRes.body.id, service_id: svcRes.body.id, group_name: 'test' });
  const memRes = await request(app).post('/api/members').auth(...AUTH)
    .send({ subscription_id: subRes.body.id, email: 'member@test.com' });
  assert.equal(memRes.status, 201);

  const delRes = await request(app).delete(`/api/subscriptions?id=${subRes.body.id}`).auth(...AUTH);
  assert.equal(delRes.status, 400);
  assert.match(delRes.body.error, /無法刪除訂閱/);
});

test('產生 Telegram 綁定連結，成員 /start 後完成綁定，可再解除', async () => {
  const accRes = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'tg-bind@icloud.com', currency: 'HKD', balance: 0 });
  const svcRes = await request(app).post('/api/services').auth(...AUTH)
    .send({ name: 'TG Bind Service', base_price: 10, currency: 'HKD', cycle: 'monthly' });
  const subRes = await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({ account_id: accRes.body.id, service_id: svcRes.body.id, group_name: 'test' });
  const memRes = await request(app).post('/api/members').auth(...AUTH)
    .send({ subscription_id: subRes.body.id, email: 'bind-member@test.com' });
  assert.equal(memRes.status, 201);

  const linkRes = await request(app).post(`/api/members/${memRes.body.id}/telegram-bind-link`).auth(...AUTH);
  assert.equal(linkRes.status, 200);
  assert.match(linkRes.body.bind_url, /^https:\/\/t\.me\/test_bot\?start=/);

  const token = linkRes.body.bind_url.split('start=')[1];

  await handleTelegramUpdate({
    update_id: 1,
    message: { text: `/start ${token}`, chat: { id: 999888777 } },
  });

  const membersRes = await request(app).get('/api/members').auth(...AUTH);
  const bound = membersRes.body.find((m: any) => m.id === memRes.body.id);
  assert.equal(bound.telegram_chat_id, '999888777');
  assert.equal(bound.telegram_bind_token, null);

  const unbindRes = await request(app).delete(`/api/members/${memRes.body.id}/telegram-bind`).auth(...AUTH);
  assert.equal(unbindRes.status, 200);

  const afterUnbind = await request(app).get('/api/members').auth(...AUTH);
  assert.equal(afterUnbind.body.find((m: any) => m.id === memRes.body.id).telegram_chat_id, null);
});

test('繳費提醒：發送有節流、成員回報只是待確認、要管理員確認才算已繳', async () => {
  const accRes = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'reminder@icloud.com', currency: 'HKD', balance: 0 });
  const svcRes = await request(app).post('/api/services').auth(...AUTH)
    .send({ name: 'Reminder Service', base_price: 10, currency: 'HKD', cycle: 'monthly' });
  const groupRes = await request(app).post('/api/telegram-groups').auth(...AUTH)
    .send({ name: 'Reminder Group', billing_cycle_type: 'monthly', start_date: '2026-01-01' });
  const subRes = await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({ account_id: accRes.body.id, service_id: svcRes.body.id, telegram_group_id: groupRes.body.id, group_name: 'test' });
  const memRes = await request(app).post('/api/members').auth(...AUTH)
    .send({ subscription_id: subRes.body.id, email: 'reminder-member@test.com' });

  const linkRes = await request(app).post(`/api/members/${memRes.body.id}/telegram-bind-link`).auth(...AUTH);
  const token = linkRes.body.bind_url.split('start=')[1];
  await handleTelegramUpdate({ update_id: 2, message: { text: `/start ${token}`, chat: { id: 111222333 } } });

  const cycleRes = await request(app).post('/api/billing-cycles').auth(...AUTH)
    .send({ telegram_group_id: groupRes.body.id, start_date: '2026-01-01', end_date: '2026-01-31', amount_per_member: 20 });
  assert.equal(cycleRes.body.member_count, 1);

  const firstRun = await runReminderCheck();
  assert.equal(firstRun.sent, 1);

  const secondRun = await runReminderCheck();
  assert.equal(secondRun.sent, 0);

  const paymentsRes = await request(app).get(`/api/member-payments?billing_cycle_id=${cycleRes.body.id}`).auth(...AUTH);
  const payment = paymentsRes.body[0];
  assert.ok(payment.last_reminded_at);

  await handleTelegramUpdate({
    update_id: 3,
    callback_query: { id: 'cb1', data: `report_paid:${payment.id}`, message: { chat: { id: 111222333 } } },
  });

  const afterReport = await request(app).get(`/api/member-payments?id=${payment.id}`).auth(...AUTH);
  assert.ok(afterReport.body.payment_reported_at);
  assert.equal(afterReport.body.paid, 0);

  const confirmRes = await request(app).put(`/api/member-payments?id=${payment.id}`).auth(...AUTH)
    .send({ paid: true });
  assert.equal(confirmRes.status, 200);
  assert.equal(confirmRes.body.paid, 1);
});

test('不同 Telegram 群組的成員各自綁定自己的 chat_id，提醒不會送錯群組', async () => {
  const accA = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'multi-group-a@icloud.com', currency: 'HKD', balance: 0 });
  const accB = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'multi-group-b@icloud.com', currency: 'HKD', balance: 0 });
  const svc = await request(app).post('/api/services').auth(...AUTH)
    .send({ name: 'Multi Group Service', base_price: 10, currency: 'HKD', cycle: 'monthly' });

  const groupA = await request(app).post('/api/telegram-groups').auth(...AUTH)
    .send({ name: 'Group Alpha', billing_cycle_type: 'monthly', start_date: '2026-01-01' });
  const groupB = await request(app).post('/api/telegram-groups').auth(...AUTH)
    .send({ name: 'Group Beta', billing_cycle_type: 'monthly', start_date: '2026-01-01' });

  const subA = await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({ account_id: accA.body.id, service_id: svc.body.id, telegram_group_id: groupA.body.id, group_name: 'test' });
  const subB = await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({ account_id: accB.body.id, service_id: svc.body.id, telegram_group_id: groupB.body.id, group_name: 'test' });

  const memA = await request(app).post('/api/members').auth(...AUTH)
    .send({ subscription_id: subA.body.id, email: 'member-a@test.com' });
  const memB = await request(app).post('/api/members').auth(...AUTH)
    .send({ subscription_id: subB.body.id, email: 'member-b@test.com' });

  const linkA = await request(app).post(`/api/members/${memA.body.id}/telegram-bind-link`).auth(...AUTH);
  const linkB = await request(app).post(`/api/members/${memB.body.id}/telegram-bind-link`).auth(...AUTH);
  const tokenA = linkA.body.bind_url.split('start=')[1];
  const tokenB = linkB.body.bind_url.split('start=')[1];

  // 兩個成員各自用「自己的」Telegram chat_id 綁定——刻意選兩個不會混淆的假 ID
  await handleTelegramUpdate({ update_id: 10, message: { text: `/start ${tokenA}`, chat: { id: 'chat-AAA-111' } } });
  await handleTelegramUpdate({ update_id: 11, message: { text: `/start ${tokenB}`, chat: { id: 'chat-BBB-222' } } });

  const cycleA = await request(app).post('/api/billing-cycles').auth(...AUTH)
    .send({ telegram_group_id: groupA.body.id, start_date: '2026-01-01', end_date: '2026-01-31', amount_per_member: 15 });
  const cycleB = await request(app).post('/api/billing-cycles').auth(...AUTH)
    .send({ telegram_group_id: groupB.body.id, start_date: '2026-01-01', end_date: '2026-01-31', amount_per_member: 25 });
  assert.equal(cycleA.body.member_count, 1);
  assert.equal(cycleB.body.member_count, 1);

  telegramSendCalls.length = 0; // 只看這次提醒觸發的呼叫，排除前面測試留下的紀錄
  const result = await runReminderCheck();
  assert.equal(result.sent, 2);

  const callToA = telegramSendCalls.find((c) => c.chat_id === 'chat-AAA-111');
  const callToB = telegramSendCalls.find((c) => c.chat_id === 'chat-BBB-222');

  assert.ok(callToA, 'Group Alpha 的成員應該收到自己 chat_id 的提醒');
  assert.match(callToA!.text, /Group Alpha/);
  assert.doesNotMatch(callToA!.text, /Group Beta/);
  assert.match(callToA!.text, /15/);

  assert.ok(callToB, 'Group Beta 的成員應該收到自己 chat_id 的提醒');
  assert.match(callToB!.text, /Group Beta/);
  assert.doesNotMatch(callToB!.text, /Group Alpha/);
  assert.match(callToB!.text, /25/);

  // 沒有任何一筆送到對方的 chat_id 上
  assert.equal(telegramSendCalls.filter((c) => c.chat_id === 'chat-AAA-111').length, 1);
  assert.equal(telegramSendCalls.filter((c) => c.chat_id === 'chat-BBB-222').length, 1);
});

test('帳單週期建立後才加入的成員，也要自動補上待繳紀錄', async () => {
  const accRes = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'backfill@icloud.com', currency: 'HKD', balance: 0 });
  const svcRes = await request(app).post('/api/services').auth(...AUTH)
    .send({ name: 'Backfill Service', base_price: 10, currency: 'HKD', cycle: 'monthly' });
  const groupRes = await request(app).post('/api/telegram-groups').auth(...AUTH)
    .send({ name: 'Backfill Group', billing_cycle_type: 'monthly', start_date: '2026-01-01' });
  const subRes = await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({ account_id: accRes.body.id, service_id: svcRes.body.id, telegram_group_id: groupRes.body.id, group_name: 'test' });

  const cycleRes = await request(app).post('/api/billing-cycles').auth(...AUTH)
    .send({ telegram_group_id: groupRes.body.id, start_date: '2026-01-01', end_date: '2026-01-31', amount_per_member: 20 });
  assert.equal(cycleRes.status, 201);
  assert.equal(cycleRes.body.member_count, 0);

  const memRes = await request(app).post('/api/members').auth(...AUTH)
    .send({ subscription_id: subRes.body.id, email: 'late-joiner@test.com' });
  assert.equal(memRes.status, 201);

  const paymentsRes = await request(app).get(`/api/member-payments?billing_cycle_id=${cycleRes.body.id}`).auth(...AUTH);
  assert.equal(paymentsRes.body.length, 1);
  assert.equal(paymentsRes.body[0].amount, 20);
});

test('Telegram 群組可以設定 chat_id，也可以清空', async () => {
  const groupRes = await request(app).post('/api/telegram-groups').auth(...AUTH)
    .send({ name: 'Chat ID Test Group', billing_cycle_type: 'monthly', start_date: '2026-01-01', chat_id: '-1009876543210' });
  assert.equal(groupRes.status, 201);
  assert.equal(groupRes.body.chat_id, '-1009876543210');

  const clearRes = await request(app).put(`/api/telegram-groups?id=${groupRes.body.id}`).auth(...AUTH)
    .send({ chat_id: '' });
  assert.equal(clearRes.status, 200);
  assert.equal(clearRes.body.chat_id, null);
});

test('群組設定 chat_id 後，繳費提醒會發到群組聊天室、列出未繳名單，且有節流', async () => {
  const acc1 = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'group-broadcast-1@icloud.com', currency: 'HKD', balance: 0 });
  const acc2 = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'group-broadcast-2@icloud.com', currency: 'HKD', balance: 0 });
  const svc = await request(app).post('/api/services').auth(...AUTH)
    .send({ name: 'Group Broadcast Service', base_price: 10, currency: 'HKD', cycle: 'monthly' });
  const group = await request(app).post('/api/telegram-groups').auth(...AUTH)
    .send({ name: 'Broadcast Group', billing_cycle_type: 'monthly', start_date: '2026-01-01', chat_id: 'group-chat-999' });

  const sub1 = await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({ account_id: acc1.body.id, service_id: svc.body.id, telegram_group_id: group.body.id, group_name: 'test' });
  const sub2 = await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({ account_id: acc2.body.id, service_id: svc.body.id, telegram_group_id: group.body.id, group_name: 'test' });

  const mem1 = await request(app).post('/api/members').auth(...AUTH)
    .send({ subscription_id: sub1.body.id, email: 'broadcast-unpaid@test.com' });
  const mem2 = await request(app).post('/api/members').auth(...AUTH)
    .send({ subscription_id: sub2.body.id, email: 'broadcast-paid@test.com' });

  const cycle = await request(app).post('/api/billing-cycles').auth(...AUTH)
    .send({ telegram_group_id: group.body.id, start_date: '2026-01-01', end_date: '2026-01-31', amount_per_member: 30 });
  assert.equal(cycle.body.member_count, 2);

  const paymentsRes = await request(app).get(`/api/member-payments?billing_cycle_id=${cycle.body.id}`).auth(...AUTH);
  const paymentForMem2 = paymentsRes.body.find((p: any) => p.member_id === mem2.body.id);
  await request(app).put(`/api/member-payments?id=${paymentForMem2.id}`).auth(...AUTH).send({ paid: true });

  telegramSendCalls.length = 0;
  const firstRun = await runReminderCheck();
  assert.equal(firstRun.sent, 1);

  const groupCall = telegramSendCalls.find((c) => c.chat_id === 'group-chat-999');
  assert.ok(groupCall, '應該送一則訊息到群組聊天室');
  assert.match(groupCall!.text, /Broadcast Group/);
  assert.match(groupCall!.text, /broadcast-unpaid@test\.com/);
  assert.doesNotMatch(groupCall!.text, /broadcast-paid@test\.com/);

  // 節流：同一天再跑一次不會重複發送到群組
  telegramSendCalls.length = 0;
  const secondRun = await runReminderCheck();
  assert.equal(telegramSendCalls.filter((c) => c.chat_id === 'group-chat-999').length, 0);
  assert.equal(secondRun.sent, 0);
});

test('GET /api/history 支援 account_id 與 limit 過濾並回傳 currency，/api/history/trend 正確反推月餘額', async () => {
  const accHkd = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'trend-hkd@icloud.com', currency: 'HKD', balance: 0 });
  const accUsd = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'trend-usd@icloud.com', currency: 'USD', balance: 0 });
  assert.equal(accHkd.status, 201);
  assert.equal(accUsd.status, 201);

  const rechRes = await request(app).post('/api/recharge').auth(...AUTH)
    .send([{ account_id: accUsd.body.id, amount: 10, memo: 'USD Gift Card' }]);
  assert.equal(rechRes.status, 201);

  // 取得目前所有帳號 HKD 總餘額，並插入上月加值與當月扣款／調帳以驗證反推邏輯
  const now = new Date();
  const prevMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15));
  const prevMonthStr = prevMonthDate.toISOString();
  const prevYm = prevMonthStr.slice(0, 7);
  const currYm = now.toISOString().slice(0, 7);

  // 模擬上月在 HKD 帳號加值 200（同步更新 balance +200）與當月扣款 -50（balance -50）
  db.prepare('UPDATE accounts SET balance = balance + 150 WHERE id = ?').run(accHkd.body.id);
  db.prepare('INSERT INTO history (id, account_id, type, amount, created_at, memo) VALUES (?, ?, ?, ?, ?, ?)')
    .run('hist-prev-rech', accHkd.body.id, 'recharge', 200, prevMonthStr, '上月加值');
  db.prepare('INSERT INTO history (id, account_id, type, amount, created_at, memo) VALUES (?, ?, ?, ?, ?, ?)')
    .run('hist-curr-ded', accHkd.body.id, 'deduction', -50, now.toISOString(), '本月扣款');

  const histFiltered = await request(app).get(`/api/history?account_id=${accUsd.body.id}&limit=1`).auth(...AUTH);
  assert.equal(histFiltered.status, 200);
  assert.equal(histFiltered.body.length, 1);
  assert.equal(histFiltered.body[0].currency, 'USD');
  assert.equal(histFiltered.body[0].apple_id, 'trend-usd@icloud.com');

  const trendRes = await request(app).get('/api/history/trend?months=3').auth(...AUTH);
  assert.equal(trendRes.status, 200);
  assert.equal(trendRes.body.length, 3);

  const prevPoint = trendRes.body.find((p: any) => p.month === prevYm);
  const currPoint = trendRes.body.find((p: any) => p.month === currYm);
  assert.ok(prevPoint && currPoint);
  // 當月：USD +10*7.82=78.2, HKD -50 => netChange = +28.2；上月月底餘額應等於本月月底餘額 - 28.2
  assert.equal(currPoint.recharged >= 78.2, true);
  assert.equal(currPoint.deducted >= 50, true);
  assert.equal(prevPoint.recharged, 200);
  assert.equal(Number((currPoint.balance - prevPoint.balance).toFixed(2)), Number((currPoint.recharged - currPoint.deducted).toFixed(2)));
});

test('Telegram 群組列表附帶 active 週期進度、詳情附帶 member 物件、PUT 可清空連結與備註', async () => {
  const acc = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'tg-progress@icloud.com', currency: 'HKD', balance: 0 });
  const svc = await request(app).post('/api/services').auth(...AUTH)
    .send({ name: 'TG Progress Service', base_price: 20, currency: 'HKD', cycle: 'monthly' });
  const group = await request(app).post('/api/telegram-groups').auth(...AUTH)
    .send({
      name: 'Progress Group',
      billing_cycle_type: 'monthly',
      start_date: '2026-01-01',
      telegram_link: 'https://t.me/test',
      notes: 'initial note',
    });
  assert.equal(group.status, 201);

  const sub = await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({ account_id: acc.body.id, service_id: svc.body.id, telegram_group_id: group.body.id, group_name: 'test' });
  const mem1 = await request(app).post('/api/members').auth(...AUTH)
    .send({ subscription_id: sub.body.id, email: 'p1@test.com', memo: '備註1' });
  await request(app).post('/api/members').auth(...AUTH)
    .send({ subscription_id: sub.body.id, email: 'p2@test.com' });

  const cycle = await request(app).post('/api/billing-cycles').auth(...AUTH)
    .send({ telegram_group_id: group.body.id, start_date: '2026-02-01', end_date: '2026-02-28', amount_per_member: 35 });
  assert.equal(cycle.status, 201);

  // 透過 PUT /api/members 將其中一人標記為已繳費，驗證同步更新進行中週期 member_payments
  const memUpdate = await request(app).put('/api/members').auth(...AUTH)
    .send({ id: mem1.body.id, subscription_id: sub.body.id, email: 'p1@test.com', payment_status: true });
  assert.equal(memUpdate.status, 200);

  const listRes = await request(app).get('/api/telegram-groups').auth(...AUTH);
  const listed = listRes.body.find((g: any) => g.id === group.body.id);
  assert.equal(listed.active_cycle_id, cycle.body.id);
  assert.equal(listed.paid_members, 1);
  assert.equal(listed.total_members, 2);
  assert.equal(listed.active_cycle_amount, 35);

  const detailRes = await request(app).get(`/api/telegram-groups?id=${group.body.id}`).auth(...AUTH);
  assert.equal(detailRes.status, 200);
  const firstPayment = detailRes.body.billing_cycles[0].member_payments.find((mp: any) => mp.member_id === mem1.body.id);
  assert.equal(firstPayment.paid, 1);
  assert.equal(firstPayment.status, 'paid');
  assert.deepEqual(firstPayment.member, { id: mem1.body.id, email: 'p1@test.com', memo: '備註1' });

  const clearPut = await request(app).put(`/api/telegram-groups?id=${group.body.id}`).auth(...AUTH)
    .send({ telegram_link: '', notes: '' });
  assert.equal(clearPut.status, 200);
  assert.equal(clearPut.body.telegram_link, null);
  assert.equal(clearPut.body.notes, null);
});

test('帳務驗證、FK 刪除防呆、JSON 錯誤格式與低餘額總月消耗計算', async () => {
  // 1. 帳號必填名稱檢查
  const emptyAcc = await request(app).post('/api/accounts').auth(...AUTH).send({ apple_id: '   ', currency: 'HKD' });
  assert.equal(emptyAcc.status, 400);
  assert.equal(emptyAcc.body.error, '請輸入帳號名稱');

  // 2. recharge 擋下不合法金額（<= 0 / 非數字 / 空值）並回傳 JSON error
  const acc = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'validation-acc@icloud.com', currency: 'HKD', balance: 150 });
  const badBatch = await request(app).post('/api/recharge').auth(...AUTH)
    .send({ account_ids: [acc.body.id], amount: -10 });
  assert.equal(badBatch.status, 400);
  assert.ok(badBatch.body.error);

  const badArray = await request(app).post('/api/recharge').auth(...AUTH)
    .send([{ account_id: acc.body.id, amount: 'abc' }]);
  assert.equal(badArray.status, 400);
  assert.ok(badArray.body.error);

  // 3. PUT /api/members 驗證不存在的 subscription_id，並維持 JSON 400 錯誤格式
  const missingMemberPut = await request(app).put('/api/members').auth(...AUTH).send({});
  assert.equal(missingMemberPut.status, 400);
  assert.equal(missingMemberPut.body.error, 'Missing Member ID');

  // 4. DELETE /api/accounts 檢查 member_payments FK 防呆
  const accFk = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'fk-payment-acc@icloud.com', currency: 'HKD', balance: 0 });
  const grpFk = await request(app).post('/api/telegram-groups').auth(...AUTH)
    .send({ name: 'FK Guard Group', billing_cycle_type: 'monthly', start_date: '2026-01-01' });
  const cycFk = await request(app).post('/api/billing-cycles').auth(...AUTH)
    .send({ telegram_group_id: grpFk.body.id, start_date: '2026-03-01', end_date: '2026-03-31', amount_per_member: 10 });
  db.prepare('INSERT INTO member_payments (id, billing_cycle_id, account_id, amount, paid) VALUES (?, ?, ?, ?, ?)')
    .run('mp-fk-guard', cycFk.body.id, accFk.body.id, 10, 0);

  const delFkRes = await request(app).delete(`/api/accounts?id=${accFk.body.id}`).auth(...AUTH);
  assert.equal(delFkRes.status, 400);
  assert.match(delFkRes.body.error, /群組收款紀錄關聯/);

  // 5. runSync() 使用帳號總月消耗計算低餘額預警與 Estimated Runway 拼字
  const svcToday = await request(app).post('/api/services').auth(...AUTH)
    .send({ name: 'Today Burn Svc', base_price: 50, currency: 'HKD', cycle: 'monthly' });
  const svcOtherDay = await request(app).post('/api/services').auth(...AUTH)
    .send({ name: 'Other Day Burn Svc', base_price: 1200, currency: 'HKD', cycle: 'yearly' }); // 100/月

  const now = new Date();
  const otherDay = now.getDate() === 1 ? 2 : 1;
  const otherDateIso = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), otherDay)).toISOString();

  await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({ account_id: acc.body.id, service_id: svcToday.body.id, start_date: now.toISOString(), group_name: 'burn-1' });
  await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({ account_id: acc.body.id, service_id: svcOtherDay.body.id, start_date: otherDateIso, group_name: 'burn-2' });

  // 扣款前餘額 150，今日扣 50 後剩 100；若只算今日扣款 50 會誤判剩 2 個月不警告，但總月消耗 50+100=150 -> 100/150 < 2 應觸發警告
  const prevChatId = process.env.TELEGRAM_CHAT_ID;
  process.env.TELEGRAM_CHAT_ID = 'alert-chat-1';
  telegramSendCalls.length = 0;
  try {
    await runSync();
  } finally {
    if (prevChatId === undefined) delete process.env.TELEGRAM_CHAT_ID;
    else process.env.TELEGRAM_CHAT_ID = prevChatId;
  }

  const alertCall = telegramSendCalls.find((c) => c.chat_id === 'alert-chat-1');
  assert.ok(alertCall, '應依帳號所有訂閱月消耗發送低餘額警告');
  assert.match(alertCall!.text, /Estimated Runway: < 2 months/);
  assert.doesNotMatch(alertCall!.text, /Runaway/);
});

test('PATCH /api/accounts/:id/balance 調帳後可從 balance-adjustments 與 audit 查到完整稽核紀錄', async () => {
  const accRes = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'audit-adj@icloud.com', currency: 'HKD', balance: 120 });
  assert.equal(accRes.status, 201);

  const adjRes = await request(app).patch(`/api/accounts/${accRes.body.id}/balance`).auth(...AUTH)
    .send({ adjustment_amount: -25.5, reason: '手續費校正', operator: 'auditor' });
  assert.equal(adjRes.status, 200);
  assert.equal(adjRes.body.old_balance, 120);
  assert.equal(adjRes.body.new_balance, 94.5);
  assert.equal(adjRes.body.adjustment_amount, -25.5);

  const baListRes = await request(app).get(`/api/balance-adjustments?account_id=${accRes.body.id}`).auth(...AUTH);
  assert.equal(baListRes.status, 200);
  assert.equal(baListRes.body.data.length, 1);
  assert.equal(baListRes.body.data[0].old_balance, 120);
  assert.equal(baListRes.body.data[0].new_balance, 94.5);
  assert.equal(baListRes.body.data[0].reason, '手續費校正');
  assert.equal(baListRes.body.data[0].operator, 'auditor');
  assert.equal(baListRes.body.data[0].apple_id, 'audit-adj@icloud.com');

  const auditRes = await request(app)
    .get(`/api/audit?entity_type=account&entity_id=${accRes.body.id}&action_type=balance_adjustment`)
    .auth(...AUTH);
  assert.equal(auditRes.status, 200);
  assert.equal(auditRes.body.data.length, 1);
  assert.deepEqual(auditRes.body.data[0].old_value, { balance: 120 });
  assert.deepEqual(auditRes.body.data[0].new_value, { balance: 94.5 });
  assert.equal(auditRes.body.data[0].reason, '手續費校正');
  assert.equal(auditRes.body.data[0].operator, 'auditor');
});

test('POST /api/recharge 阻擋跨幣別與無效數值(0, -10)，同幣別批次加值成功並寫入 history', async () => {
  const hkd1 = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'rech-hkd-1@icloud.com', currency: 'HKD', balance: 20 });
  const hkd2 = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'rech-hkd-2@icloud.com', currency: 'HKD', balance: 50 });
  const tryAcc = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'rech-try@icloud.com', currency: 'TRY', balance: 100 });
  assert.equal(hkd1.status, 201);
  assert.equal(hkd2.status, 201);
  assert.equal(tryAcc.status, 201);

  // 1. 無效數值 0 與 -10 皆應回傳 400
  const zeroRes = await request(app).post('/api/recharge').auth(...AUTH)
    .send({ account_ids: [hkd1.body.id], amount: 0 });
  assert.equal(zeroRes.status, 400);
  assert.match(zeroRes.body.error, /大於 0/);

  const negRes = await request(app).post('/api/recharge').auth(...AUTH)
    .send([{ account_id: hkd1.body.id, amount: -10 }]);
  assert.equal(negRes.status, 400);
  assert.match(negRes.body.error, /大於 0/);

  // 2. 跨幣別混選帳號阻擋（回 400）
  const crossRes = await request(app).post('/api/recharge').auth(...AUTH)
    .send({ account_ids: [hkd1.body.id, tryAcc.body.id], amount: 100 });
  assert.equal(crossRes.status, 400);
  assert.match(crossRes.body.error, /不同地區/);

  // 3. 同幣別批次加值成功並寫入 history
  const batchRes = await request(app).post('/api/recharge').auth(...AUTH)
    .send({
      account_ids: [hkd1.body.id, hkd2.body.id],
      amount: 80,
      gift_card: 'GC-HKD-80',
      operator: 'admin',
    });
  assert.equal(batchRes.status, 201);
  assert.equal(batchRes.body.success, 2);
  assert.equal(batchRes.body.failed, 0);

  const hist1 = await request(app).get(`/api/history?account_id=${hkd1.body.id}`).auth(...AUTH);
  const hist2 = await request(app).get(`/api/history?account_id=${hkd2.body.id}`).auth(...AUTH);
  assert.equal(hist1.body[0].type, 'recharge');
  assert.equal(hist1.body[0].amount, 80);
  assert.equal(hist1.body[0].memo, 'GC-HKD-80');
  assert.equal(hist2.body[0].type, 'recharge');
  assert.equal(hist2.body[0].amount, 80);

  const accountsRes = await request(app).get('/api/accounts').auth(...AUTH);
  assert.equal(accountsRes.body.find((a: any) => a.id === hkd1.body.id).balance, 100);
  assert.equal(accountsRes.body.find((a: any) => a.id === hkd2.body.id).balance, 130);
});

test('POST/PUT/DELETE /api/billing-cycles 生命週期與 POST /api/member-payments/refund 退款驗證', async () => {
  const acc = await request(app).post('/api/accounts').auth(...AUTH)
    .send({ apple_id: 'cycle-lifecycle@icloud.com', currency: 'HKD', balance: 0 });
  const svc = await request(app).post('/api/services').auth(...AUTH)
    .send({ name: 'Cycle Lifecycle Svc', base_price: 40, currency: 'HKD', cycle: 'monthly' });
  const group = await request(app).post('/api/telegram-groups').auth(...AUTH)
    .send({ name: 'Lifecycle Group', billing_cycle_type: 'monthly', start_date: '2026-01-01' });
  const sub = await request(app).post('/api/subscriptions').auth(...AUTH)
    .send({ account_id: acc.body.id, service_id: svc.body.id, telegram_group_id: group.body.id, group_name: 'lc' });
  const paidMember = await request(app).post('/api/members').auth(...AUTH)
    .send({ subscription_id: sub.body.id, email: 'lc-paid@test.com' });
  const unpaidMember = await request(app).post('/api/members').auth(...AUTH)
    .send({ subscription_id: sub.body.id, email: 'lc-unpaid@test.com' });

  // 建立週期 (POST)
  const createCycle = await request(app).post('/api/billing-cycles').auth(...AUTH)
    .send({ telegram_group_id: group.body.id, start_date: '2026-04-01', end_date: '2026-04-30', amount_per_member: 40 });
  assert.equal(createCycle.status, 201);
  assert.equal(createCycle.body.member_count, 2);

  // 更新週期 (PUT)
  const updateCycle = await request(app).put(`/api/billing-cycles?id=${createCycle.body.id}`).auth(...AUTH)
    .send({ amount_per_member: 45, end_date: '2026-05-01' });
  assert.equal(updateCycle.status, 200);
  assert.equal(updateCycle.body.amount_per_member, 45);
  assert.equal(updateCycle.body.end_date, '2026-05-01');

  const paymentsRes = await request(app).get(`/api/member-payments?billing_cycle_id=${createCycle.body.id}`).auth(...AUTH);
  const paidRec = paymentsRes.body.find((p: any) => p.member_id === paidMember.body.id);
  const unpaidRec = paymentsRes.body.find((p: any) => p.member_id === unpaidMember.body.id);

  // 未付款成員不可退款 (400)
  const unpaidRefund = await request(app).post('/api/member-payments/refund').auth(...AUTH)
    .send({ member_payment_id: unpaidRec.id, refund_amount: 10 });
  assert.equal(unpaidRefund.status, 400);
  assert.match(unpaidRefund.body.error, /尚未付款/);

  // 標記已付款後，刪除該週期應被阻擋 (400)
  await request(app).put(`/api/member-payments?id=${paidRec.id}`).auth(...AUTH).send({ paid: true });
  const blockedDelete = await request(app).delete(`/api/billing-cycles?id=${createCycle.body.id}`).auth(...AUTH);
  assert.equal(blockedDelete.status, 400);
  assert.match(blockedDelete.body.error, /請先處理退款/);

  // 退款金額超過每人金額應被阻擋 (400)
  const overRefund = await request(app).post('/api/member-payments/refund').auth(...AUTH)
    .send({ member_payment_id: paidRec.id, refund_amount: 50 });
  assert.equal(overRefund.status, 400);
  assert.match(overRefund.body.error, /不能超過/);

  // 已付款成員執行合法退款成功 (200)
  const validRefund = await request(app).post('/api/member-payments/refund').auth(...AUTH)
    .send({ member_payment_id: paidRec.id, refund_amount: 45 });
  assert.equal(validRefund.status, 200);
  assert.equal(validRefund.body.refund_amount, 45);
  assert.ok(validRefund.body.refunded_at);

  const refundAudit = await request(app)
    .get(`/api/audit?entity_type=member_payment&entity_id=${paidRec.id}&action_type=REFUND`)
    .auth(...AUTH);
  assert.equal(refundAudit.status, 200);
  assert.equal(refundAudit.body.data.length, 1);

  // 建立無已付款成員的週期可成功刪除 (DELETE)
  const emptyGroup = await request(app).post('/api/telegram-groups').auth(...AUTH)
    .send({ name: 'Deletable Group', billing_cycle_type: 'monthly', start_date: '2026-01-01' });
  const deletableCycle = await request(app).post('/api/billing-cycles').auth(...AUTH)
    .send({ telegram_group_id: emptyGroup.body.id, start_date: '2026-05-01', end_date: '2026-05-31', amount_per_member: 20 });
  assert.equal(deletableCycle.status, 201);

  const deleteRes = await request(app).delete(`/api/billing-cycles?id=${deletableCycle.body.id}`).auth(...AUTH);
  assert.equal(deleteRes.status, 200);
  assert.equal(deleteRes.body.success, true);

  const afterDelGet = await request(app).get(`/api/billing-cycles?id=${deletableCycle.body.id}`).auth(...AUTH);
  assert.equal(afterDelGet.status, 404);
});

test('GET /api/history/trend?months=6 回傳 6 筆升冪月份資料且當月 balance 與總折合 HKD 一致', async () => {
  const accountsRes = await request(app).get('/api/accounts').auth(...AUTH);
  assert.equal(accountsRes.status, 200);

  let expectedTotalHKD = 0;
  for (const acc of accountsRes.body) {
    expectedTotalHKD += convertToHKD(acc.balance || 0, acc.currency);
  }
  const roundedExpectedHKD = Number(expectedTotalHKD.toFixed(2));

  const trendRes = await request(app).get('/api/history/trend?months=6').auth(...AUTH);
  assert.equal(trendRes.status, 200);
  assert.equal(trendRes.body.length, 6);

  for (let i = 0; i < trendRes.body.length - 1; i++) {
    assert.ok(trendRes.body[i].month < trendRes.body[i + 1].month, '月份應嚴格升冪排列');
  }

  const currentYm = new Date().toISOString().slice(0, 7);
  const latestPoint = trendRes.body[trendRes.body.length - 1];
  assert.equal(latestPoint.month, currentYm);
  assert.equal(latestPoint.balance, roundedExpectedHKD);
});
