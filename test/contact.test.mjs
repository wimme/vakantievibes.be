import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sendContact } from '../src/lib/contact.ts';

const details = { name: 'Test', email: 'test@example.test', telephone: '', message: 'Hello', captcha: 'ABC123' };

test('submits the existing contact API shape and omits an empty telephone', async () => {
  const fetcher = async (url, options) => {
    assert.equal(url, '/system/json/');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), {
      module: 'contact',
      action: 'sendemail',
      params: { name: 'Test', email: 'test@example.test', message: 'Hello', captcha: 'ABC123' },
    });
    return Response.json({ success: true });
  };
  assert.equal(await sendContact(details, fetcher), 'success');
});

test('includes an optional telephone and distinguishes CAPTCHA errors', async () => {
  const fetcher = async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body).params.fields, { telephone: '123' });
    return Response.json({ fields: ['captcha'] }, { status: 422 });
  };
  assert.equal(await sendContact({ ...details, telephone: '123' }, fetcher), 'captcha');
  assert.equal(await sendContact(details, async () => Response.json({ fields: ['name'] }, { status: 422 })), 'validation');
});

test('does not report success for failed or unexpected responses', async () => {
  for (const response of [
    Response.json({ success: false }),
    Response.json({ success: true }, { status: 500 }),
    Response.json({ displayerror: 'Unexpected error' }, { status: 422 }),
    new Response('not json'),
  ]) {
    await assert.rejects(sendContact(details, async () => response));
  }
  await assert.rejects(sendContact(details, async () => { throw new Error('Offline'); }), /Offline/);
});
