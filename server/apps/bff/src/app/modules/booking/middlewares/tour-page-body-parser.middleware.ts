import { json, type RequestHandler } from 'express';

import { TOUR_PAGE_REQUEST_MAX_BYTES } from '@common/constants/tour.constants';

const pageWritePath =
  /^\/(?:tours|website-content)\/[^/]+\/(drafts|publish)\/[^/]+\/?$/;

export function tourPageBodyParser(globalPrefix: string): RequestHandler {
  const prefix = globalPrefix.replace(/^\/+|\/+$/g, '').toLowerCase();
  const pathPrefix = prefix ? `/${prefix}` : '';
  const parse = json({ limit: TOUR_PAGE_REQUEST_MAX_BYTES });

  return function parseTourPageRequest(request, response, next) {
    const path = request.path.toLowerCase();
    const action = path.startsWith(pathPrefix)
      ? pageWritePath.exec(path.slice(pathPrefix.length))?.[1]
      : undefined;

    if (
      (request.method === 'PATCH' && action === 'drafts') ||
      (request.method === 'POST' && action === 'publish')
    ) {
      parse(request, response, next);

      return;
    }

    next();
  };
}
