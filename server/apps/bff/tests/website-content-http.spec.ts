import { status as GrpcStatus } from '@grpc/grpc-js';
import { ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { RequestHandler } from 'express';
import { NEVER, of, throwError } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { MetadataKeys } from '@common/constants/common.constants';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { PermissionGuard } from '@common/guards/permissions.guard';
import type {
  PublicWebsitePageRequest,
  WriteWebsitePageRequest,
} from '@common/interfaces/grpc/identity/v1/identity';

import { PublicWebsiteContentController } from '@bff/website-content/controllers/public-website-content.controller';
import { WebsiteContentController } from '@bff/website-content/controllers/website-content.controller';

describe('Website content HTTP', () => {
  it('lists deleted pages on request, validates draft writes and resolves public links', async () => {
    const summary = {
      id: 'page-1',
      key: 'page-1',
      kind: 'page',
      title: 'Links',
      path: '/pages/links',
      archived: false,
      locales: [{ locale: 'vi', version: 2 }],
      updatedAt: '2026-12-10T00:00:00.000Z',
    };
    const page = {
      title: 'Links',
      slug: 'links',
      description: '',
      blocks: [
        {
          id: 'text',
          type: 'text',
          title: '',
          text: 'See this page',
          image: '',
          hidden: false,
          fields: {},
          items: [{ title: 'Example' }],
          links: [{ label: 'Homepage', pageId: 'home', href: '' }],
        },
      ],
    };
    const writeWebsitePage = jest.fn(
      ({ locale, version, page: contents }: WriteWebsitePageRequest) =>
        of({ summary, locale, version, page: contents }),
    );
    const getPublicWebsitePage = jest.fn(
      ({ locale }: PublicWebsitePageRequest) =>
        of({
          id: 'page-1',
          key: 'page-1',
          locale,
          path: '/pages/links',
          localizedPaths: { vi: '/pages/links' },
          redirect: false,
          page: { ...page, blocks: [] },
        }),
    );
    const listPublicWebsiteLinks = jest.fn(() =>
      of({ paths: { 'page-1': '/pages/links' } }),
    );
    const deleted = { ...summary, id: 'page-2', archived: true };
    const listWebsitePages = jest.fn(
      ({ includeDeleted }: { includeDeleted?: boolean }) =>
        of({
          items: includeDeleted ? [summary, deleted] : [summary],
          total: includeDeleted ? 2 : 1,
        }),
    );
    const getWebsitePage = jest.fn(() =>
      of({ summary, locale: 'vi', version: 2, page }),
    );
    const module = await Test.createTestingModule({
      controllers: [WebsiteContentController, PublicWebsiteContentController],
      providers: [
        {
          provide: GRPC_SERVICES.BOOKING_SERVICE,
          useValue: { getService: () => ({}) },
        },
        {
          provide: GRPC_SERVICES.IDENTITY_SERVICE,
          useValue: {
            getService: () => ({
              listWebsitePages,
              getWebsitePage,
              writeWebsitePage,
              getPublicWebsitePage,
              listPublicWebsiteLinks,
            }),
          },
        },
      ],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    const setPermissions: RequestHandler = (request, _response, next) => {
      Reflect.set(request, MetadataKeys.USER_DATA, {
        permissions: [
          PERMISSION.UI_DASHBOARD_CONTENT,
          ...(request.get('x-test-deny-read')
            ? []
            : [PERMISSION.WEBSITE_CONTENT_READ]),
          ...(request.get('x-test-content-write')
            ? [PERMISSION.WEBSITE_CONTENT_UPDATE]
            : []),
        ],
      });
      next();
    };
    app.use(setPermissions);
    app.useGlobalGuards(new PermissionGuard(app.get(Reflector)));
    app.useGlobalPipes(new ValidationPipe({ transform: true }));

    try {
      await app.listen(0, '127.0.0.1');
      const base = await app.getUrl();
      const list = async (includeDeleted: boolean) => {
        const response = await fetch(
          `${base}/website-content?locale=vi&includeDeleted=${includeDeleted}`,
        );
        expect(response.status).toBe(200);

        return response.json();
      };

      expect(await list(true)).toMatchObject({
        total: 2,
        items: [
          { id: 'page-1', archived: false },
          { id: 'page-2', archived: true },
        ],
      });
      expect(await list(false)).toMatchObject({
        total: 1,
        items: [{ id: 'page-1', archived: false }],
      });

      const write = (version: number, canWrite = true, content = page) =>
        fetch(`${base}/website-content/page-1/drafts/vi`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...(canWrite && { 'x-test-content-write': 'true' }),
          },
          body: JSON.stringify({ version, page: content }),
        });
      const writeLink = (href: string, pageId = '') =>
        write(2, true, {
          ...page,
          blocks: [
            { ...page.blocks[0], links: [{ label: 'Details', pageId, href }] },
          ],
        });

      expect((await write(2, false)).status).toBe(403);
      expect((await write(-1)).status).toBe(400);

      for (const href of [
        '//other.test',
        '/\\other.test',
        '/bad path',
        'https://',
        'javascript:void(0)',
      ]) {
        expect((await writeLink(href)).status).toBe(400);
      }

      expect((await writeLink('/details', 'home')).status).toBe(400);
      expect(writeWebsitePage).not.toHaveBeenCalled();

      for (const href of [
        '/details',
        'http://example.test',
        'HTTPS://example.test',
      ]) {
        expect((await writeLink(href)).status).toBe(200);
      }

      expect(await (await write(2)).json()).toEqual({
        summary: {
          ...summary,
          ownerId: null,
          ownerName: null,
          locales: [{ locale: 'vi', version: 2, publishedVersion: null }],
        },
        locale: 'vi',
        version: 2,
        page,
      });
      expect(writeWebsitePage).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'page-1',
          publish: false,
          page: expect.objectContaining({
            blocks: [
              expect.objectContaining({
                items: [{ values: { title: 'Example' } }],
              }),
            ],
          }),
        }),
        expect.anything(),
        expect.anything(),
      );

      const response = await fetch(
        `${base}/public/website-content/pages/links?locale=vi&kind=page`,
      );
      expect(getPublicWebsitePage).toHaveBeenCalledWith(
        {
          key: 'links',
          locale: 'vi',
          kind: 'page',
        },
        expect.anything(),
        expect.anything(),
      );
      expect(await response.json()).toMatchObject({
        id: 'page-1',
        path: '/pages/links',
      });
      const links = await fetch(
        `${base}/public/website-content/links?locale=vi`,
      );
      expect(await links.json()).toEqual({ 'page-1': '/pages/links' });

      const unavailable = throwError(() => ({
        code: GrpcStatus.UNAVAILABLE,
        details: 'Temporarily unavailable',
      }));
      listWebsitePages.mockClear().mockReturnValueOnce(unavailable);
      expect((await fetch(`${base}/website-content?locale=vi`)).status).toBe(
        200,
      );
      expect(listWebsitePages).toHaveBeenCalledTimes(2);

      getWebsitePage.mockReturnValueOnce(unavailable);
      const detailUrl = `${base}/website-content/page-1?locale=vi`;
      const browserRead = { headers: { 'x-read-retry-budget-ms': '5000' } };
      expect((await fetch(detailUrl, browserRead)).status).toBe(503);
      expect(getWebsitePage).toHaveBeenCalledTimes(1);
      expect((await fetch(detailUrl, browserRead)).status).toBe(200);
      expect(getWebsitePage).toHaveBeenCalledTimes(2);
      expect(
        (
          await fetch(detailUrl, {
            headers: { ...browserRead.headers, 'x-test-deny-read': '1' },
          })
        ).status,
      ).toBe(403);
      expect(getWebsitePage).toHaveBeenCalledTimes(2);

      listPublicWebsiteLinks.mockClear().mockImplementation(() => unavailable);
      const publicUrl = `${base}/public/website-content/links?locale=vi`;
      expect((await fetch(publicUrl)).status).toBe(503);
      expect(listPublicWebsiteLinks).toHaveBeenCalledTimes(2);
      listPublicWebsiteLinks.mockClear().mockReturnValueOnce(NEVER);
      expect(
        (
          await fetch(publicUrl, {
            headers: { 'x-read-retry-budget-ms': '20' },
          })
        ).status,
      ).toBe(504);
      expect(listPublicWebsiteLinks).toHaveBeenCalledTimes(1);
    } finally {
      await app.close();
    }
  });
});
