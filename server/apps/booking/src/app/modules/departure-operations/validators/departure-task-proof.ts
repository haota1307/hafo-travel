import { BadRequestException } from '@nestjs/common';
import type { DepartureTaskInput } from '@common/interfaces/grpc/booking/v1/booking';

const MAX_TASK_PROOF_BYTES = 2 * 1024 * 1024;

export function validateHandoverProofSize(tasks: DepartureTaskInput[]) {
  const total = tasks.reduce(
    (size, task) =>
      size + Buffer.byteLength(task.proof?.split(',')[1] ?? '', 'base64'),
    0,
  );

  if (total > MAX_TASK_PROOF_BYTES) {
    throw new BadRequestException('Task attachments exceed 2 MB');
  }
}

function matchesProofFormat(type: string, data: Buffer) {
  switch (type) {
    case 'application/pdf':
      return (
        data.subarray(0, 5).toString() === '%PDF-' &&
        data.subarray(-1024).includes('%%EOF')
      );
    case 'image/jpeg':
      return (
        data.subarray(0, 3).toString('hex') === 'ffd8ff' &&
        data.subarray(-2).toString('hex') === 'ffd9'
      );
    case 'image/png':
      return (
        data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
        data.subarray(-8).toString('hex') === '49454e44ae426082'
      );
    default:
      return false;
  }
}

export function validateTaskProof(proof: string) {
  const match =
    /^data:(application\/pdf|image\/(?:jpeg|png));base64,([A-Za-z0-9+/]+={0,2})$/.exec(
      proof,
    );

  if (!match) {
    throw new BadRequestException('Invalid task proof');
  }

  const [, type, encoded] = match;
  const data = Buffer.from(encoded, 'base64');

  if (
    data.length > MAX_TASK_PROOF_BYTES ||
    data.toString('base64') !== encoded ||
    !matchesProofFormat(type, data)
  ) {
    throw new BadRequestException('Invalid task proof');
  }
}
