import { BadGatewayException, ConflictException } from '@nestjs/common';
import type { Response } from 'express';

export async function sendTransferQr(
  url: string | undefined,
  response: Response,
) {
  if (!url?.startsWith('https://vietqr.app/img?')) {
    throw new ConflictException('QR_UNAVAILABLE');
  }

  const image = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  }).catch(() => null);
  const type = image?.headers.get('Content-Type')?.split(';')[0];

  if (
    !image?.ok ||
    !type ||
    !['image/png', 'image/jpeg', 'image/webp'].includes(type)
  ) {
    throw new BadGatewayException('QR_UNAVAILABLE');
  }

  response.type(type).send(Buffer.from(await image.arrayBuffer()));
}
