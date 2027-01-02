import { randomUUID } from 'node:crypto';
import { describePayment, PaymentFixture } from '@payment/test/payment-fixture';

describePayment('Collection adjustments', () => {
  const fixture = new PaymentFixture();
  beforeAll(() => fixture.start());
  afterAll(() => fixture.close());

  it('buffers a gap across restart and returns the original result for a replay', async () => {
    const referenceId = randomUUID();
    const command = (sequence: number, change: object) => ({
      bookingId: referenceId,
      sequence,
      commandId: randomUUID(),
      request: { referenceId, ...change },
      processId: randomUUID(),
    });
    const first = command(1, { totalVnd: 5000000 });
    const second = command(2, { holdExpiresAt: '2030-01-01T00:00:00Z' });
    const third = command(3, { totalVnd: 4000000 });
    const apply = (input: ReturnType<typeof command>) =>
      fixture.adjustments.apply(input);
    const result = await apply(first);
    expect(result).toMatchObject([{ commandId: first.commandId, sequence: 1 }]);
    expect(await apply(third)).toEqual([]);
    await fixture.restart();
    expect(await apply(second)).toMatchObject([
      { commandId: second.commandId, sequence: 2 },
      { commandId: third.commandId, sequence: 3 },
    ]);
    expect(await apply(first)).toEqual(result);
  });
});
