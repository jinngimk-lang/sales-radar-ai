import test from 'node:test'
import assert from 'node:assert/strict'
import { roomService, memoryStore } from './rooms.js'

test('a guest can check the actual invited seat and product without reading the room', async () => {
  const run = roomService(memoryStore())
  const { id, token } = await run({ action: 'create', role: 'seller', product: 'coffee', name: 'Test' })
  const { invite } = await run({ action: 'invite', id, token, role: 'buyer' })
  const preview = { action: 'preview', id, invite }
  assert.deepEqual(await run(preview), { role: 'buyer', product: 'coffee' })
  await assert.rejects(run({ ...preview, invite: 'invalid' }))
  await run({ ...preview, action: 'join', name: 'Guest' })
  await assert.rejects(run(preview))
})

test('only an owner can revoke a pending seat and the other invite remains valid', async () => {
  const run = roomService(memoryStore())
  const { id, token } = await run({ action: 'create', role: 'broker', name: 'M', product: 'pump' })
  const { invite: b } = await run({ id, token, role: 'buyer', action: 'invite' })
  const { invite: s } = await run({ id, token, role: 'seller', action: 'invite' })
  const seller = await run({ id, action: 'join', invite: s, name: 'S' })
  await assert.rejects(run({ id, token: seller.token, action: 'revoke', role: 'buyer' }))
  const state = await run({ id, token, action: 'revoke', role: 'buyer' })
  assert.deepEqual(state.pending, [])
  await assert.rejects(run({ id, action: 'join', invite: b, name: 'B' }))
  assert.ok((await run({ id, token: seller.token, action: 'read' })).role === 'seller')
})

test('a room admits each party explicitly once, protects private messages and records agreement to the latest terms', async () => {
  const run = roomService(memoryStore())
  const { id, token } = await run({
    action: 'create',
    role: 'broker',
    name: 'M',
    product: 'green coffee',
  })
  const owner = { id, token }
  const invite = await run({ ...owner, action: 'invite', role: 'seller' })
  const join = { id, action: 'join', invite: invite.invite, name: 'S' }
  const s = await run(join)
  await assert.rejects(run(join))
  await assert.rejects(run({ action: 'read', id, token: invite.invite }))
  await assert.rejects(run({ action: 'invite', id, token: s.token, role: 'buyer' }))
  const { invite: b } = await run({ ...owner, action: 'invite', role: 'buyer' })
  const buyer = await run({ id, action: 'join', invite: b, name: 'B' })
  const sent = await run({
    id,
    token: s.token,
    action: 'say',
    text: 'sample',
    role: 'buyer',
    clientId: 'sample123',
  })
  await run({ id, token: s.token, action: 'say', text: 'sample', clientId: 'sample123' })
  const state = await run({ id, token: buyer.token, action: 'read' })
  assert.equal(state.messages[0].role, 'seller')
  assert.equal(state.messages.length, 1)
  assert.ok(sent.messages[0].id)
  assert.equal(JSON.stringify(state).includes(token), false)
  await run({ ...owner, action: 'terms', terms: 'one', revision: 0 })
  const confirmed = await run({ id, token: s.token, action: 'agree', revision: 1 })
  assert.ok(confirmed.agreed.includes('seller'))
  const intent = {id,action:'intent',revision:1}
  await assert.rejects(run({...intent,token}))
  await assert.rejects(run({...intent,token:buyer.token}))
  await run({...intent,token:s.token})
  await run({...intent,token:buyer.token,action:'agree'})
  const mutual = await run({...intent,token:buyer.token})
  assert.ok(mutual.intent.buyer && mutual.intent.seller)
  assert.ok(!(await run({...intent,token:s.token,action:'withdraw'})).intent.seller)
  const updated = await run({ ...owner, action: 'terms', terms: 'two', revision: 1 })
  assert.deepEqual(updated.agreed, [])
  assert.deepEqual(updated.intent,{})
  await assert.rejects(run({ ...owner, action: 'agree', revision: 1 }))
})
