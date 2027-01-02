import { IsIn, Matches } from 'class-validator';

export class EmailCommand {
  @Matches(/^[a-f0-9-]{24,36}$/i)
  requestId: string;

  @IsIn(['booking', 'identity'])
  source: 'booking' | 'identity';

  @IsIn(['booking', 'departure', 'account'])
  kind: 'booking' | 'departure' | 'account';
}

export class EmailResult extends EmailCommand {
  @IsIn(['sent', 'failed', 'skipped', 'expired', 'retry'])
  status: 'sent' | 'failed' | 'skipped' | 'expired' | 'retry';
}
