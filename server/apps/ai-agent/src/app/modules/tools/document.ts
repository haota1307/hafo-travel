import type { WebsitePageContent } from '@common/interfaces/grpc/identity/v1/identity';
import type { TourPage } from '@common/interfaces/grpc/booking/v1/booking';
import { redact } from '@ai-agent/agent/domain/contact-redaction';

export function chunks(lines: (string | undefined)[]) {
  const texts = lines.flatMap((line) => {
    if (!line?.trim()) {
      return [];
    }

    return redact(line.trim().replace(/\s+/gu, ' ')).match(/.{1,550}/gu) ?? [];
  });

  return [...new Set(texts)];
}

export function tourChunks(page: TourPage) {
  return chunks([
    page.description,
    page.locationLabel,
    ...page.about,
    ...page.special,
    ...page.included.flatMap((col) => col.items.map((item) => item.label)),
    ...page.excluded.flatMap((col) => col.items),
    ...page.itinerary.map((day) => day.title + ' ' + day.description),
    ...page.scheduleDescription,
    ...page.schedule.map((item) => item.time + ' ' + item.description),
    page.program?.checkIn,
    page.program?.checkOut,
    ...(page.program?.description ?? []),
    ...(page.meeting?.address ?? []),
    ...(page.meeting?.description ?? []),
    ...(page.food?.description ?? []),
    ...(page.food?.meals ?? []),
    ...(page.food?.diets ?? []),
    ...page.team.flatMap((member) => [member.name, member.role, ...member.bio]),
    ...(page.layout?.blocks ?? [])
      .filter((block) => !block.hidden)
      .flatMap((block) => [
        block.title,
        block.caption,
        ...block.text.map((line) => line.runs.map((run) => run.text).join('')),
        ...block.days.map((day) => day.title + ' ' + day.description),
      ]),
  ]);
}

const builtinPages = new Map([
  ['/', 'home'],
  ['/experiences', 'experiences'],
  ['/contacts', 'contact'],
  ['/terms-and-conditions', 'terms'],
  ['/privacy-policy', 'privacy'],
]);

export function pageTarget(path: string | undefined) {
  if (!path) {
    return undefined;
  }

  const key = builtinPages.get(path);

  if (key) {
    return { key, kind: 'builtin' };
  }
  if (path.startsWith('/pages/')) {
    return { key: path.slice(7), kind: 'page' };
  }

  return undefined;
}

export function pageChunks(page: WebsitePageContent) {
  return chunks([
    page.description,
    ...page.blocks
      .filter((block) => !block.hidden)
      .flatMap((block) => [
        block.title,
        block.text,
        ...Object.values(block.fields),
        ...block.items.flatMap((item) => Object.values(item.values)),
        ...block.links.map((link) => link.label),
      ]),
  ]);
}
