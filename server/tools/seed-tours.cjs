const { randomUUID } = require('node:crypto');
const { existsSync } = require('node:fs');
const { loadEnvFile } = require('node:process');

const { v2: cloudinary } = require('cloudinary');
const { MongoClient } = require('mongoose').mongo;
const { Client } = require('pg');

const tours = require('../apps/booking/migrations/data/tours.json');

const mediaIds = {
  '/public-site/images/am-thuc-da-lat-01.webp':
    'e7510a98-5377-45d6-bbf9-7815ef2fb31a',
  '/public-site/images/am-thuc-da-lat-02.webp':
    '47c2e9a5-081d-4505-b866-00b7de6f25e1',
  '/public-site/images/am-thuc-da-lat-03.webp':
    'ca0674d1-7c45-4f43-919e-42321fb25b52',
  '/public-site/images/am-thuc-da-lat-04.webp':
    '8499163f-bf15-4c82-9ed7-492104f397f9',
  '/public-site/images/am-thuc-hoi-an-01.webp':
    'e8a783eb-469e-43b6-b23f-61ba291259b3',
  '/public-site/images/am-thuc-hoi-an-02.webp':
    '72314f2b-abaf-4b29-ae86-579ceae23a6e',
  '/public-site/images/am-thuc-hoi-an-03.webp':
    'd72299ee-6d6f-461f-9cba-edae4fafd89d',
  '/public-site/images/am-thuc-hoi-an-04.webp':
    'f1117315-ade0-4d1e-b37d-e8b72cd8467e',
  '/public-site/images/am-thuc-phu-quoc-01.webp':
    '38086893-b97f-4eba-9ce9-2a554e97e204',
  '/public-site/images/am-thuc-phu-quoc-02.webp':
    '0af85d26-7c6f-48f6-90ad-6d456ab6491a',
  '/public-site/images/am-thuc-phu-quoc-03.webp':
    'd89a0647-11d6-4868-a5da-f2daf899aed9',
  '/public-site/images/am-thuc-phu-quoc-04.webp':
    '6ddfb4b5-58f5-4389-b40a-7cb5d1a3b5ae',
  '/public-site/images/da-lat-01.webp': '7beff748-09a0-4fcc-8979-3c4c7ec92e83',
  '/public-site/images/da-lat-02.webp': 'b4c199cc-3a0d-4d9a-88d8-3f21dc476641',
  '/public-site/images/da-lat-03.webp': '4ce5263a-cc4e-4e4b-8311-6c9abf4d6c91',
  '/public-site/images/da-lat-04.webp': 'dc7c57d9-cb9d-45dd-8ba7-cb2bae3b5ccc',
  '/public-site/images/da-lat-05.webp': '6cb71d18-71ac-4bbd-98c8-17bbf0a204aa',
  '/public-site/images/da-lat-06.webp': '16798647-5cf7-4d6f-bc14-956c9f2484e3',
  '/public-site/images/ha-giang-01.webp':
    '4f2f3dfe-64b7-4519-9208-37d48d83dff9',
  '/public-site/images/ha-giang-02.webp':
    '9046c352-8128-4449-a825-dc88f6901821',
  '/public-site/images/ha-giang-03.webp':
    '5e54e462-db77-402d-acec-b1bbc1f1af02',
  '/public-site/images/ha-giang-04.webp':
    '9da56f63-ee2a-4c38-9da7-958ed53aeb66',
  '/public-site/images/ha-giang-05.webp':
    'a187086f-ba08-49f8-b6c7-c948c03b142f',
  '/public-site/images/ha-giang-06.webp':
    '51d9c3c6-5a7e-487e-9501-2311a59f88ee',
  '/public-site/images/ha-long-01.webp': '656089fa-1039-4c94-9024-683d30775b89',
  '/public-site/images/ha-long-02.webp': '04470646-f268-4450-97c5-f63f1508b556',
  '/public-site/images/ha-long-03.webp': '6433ad26-d186-4406-81b4-db6f33e27850',
  '/public-site/images/ha-long-04.webp': '8e013a48-0373-4514-a2ab-37c3a7a18439',
  '/public-site/images/ha-long-05.webp': '10965bc2-119b-4650-8fbc-1469ff39e55a',
  '/public-site/images/ha-long-06.webp': 'c859f053-0210-49ce-ad2b-7bb1b8f053d3',
  '/public-site/images/hoi-an-01.webp': 'e4c63d49-d9ab-4a71-b617-d94b9ab22c7b',
  '/public-site/images/hoi-an-02.webp': '5f9f4d5f-be67-4062-a469-219a7fe4362b',
  '/public-site/images/hoi-an-03.webp': '19df919e-ef9e-4e5e-aab4-e7d731db9a71',
  '/public-site/images/hoi-an-04.webp': '60b16079-01b9-463d-936e-1e44eac590f1',
  '/public-site/images/hoi-an-05.webp': '9eeb85bf-390e-4ed0-8f00-4ecd6775b12b',
  '/public-site/images/hoi-an-06.webp': '66550d18-480b-4578-9ccd-c1369d56b160',
  '/public-site/images/ninh-binh-01.webp':
    '9773edbd-f927-4581-9820-65d3d55a897e',
  '/public-site/images/ninh-binh-02.webp':
    '8149f923-124e-43a6-83db-40655d63edca',
  '/public-site/images/ninh-binh-03.webp':
    '48a22ef6-9354-413d-a74a-759288dd6123',
  '/public-site/images/ninh-binh-04.webp':
    '58ab6fee-1aca-450f-adb1-33abf1e2e3c5',
  '/public-site/images/ninh-binh-05.webp':
    '146b8f89-e961-4987-a489-11ae0e9f2733',
  '/public-site/images/ninh-binh-06.webp':
    'bf9b341d-b9e8-47d2-9998-87da559f6c10',
  '/public-site/images/phu-quoc-02.webp':
    'a0d6bf39-92ef-4d56-bfdc-86e75bb89f8c',
  '/public-site/images/phu-quoc-03.webp':
    '39b55094-7d7a-4192-b542-8b877e7aac5c',
  '/public-site/images/phu-quoc-04.webp':
    '8bef566c-d42c-495d-b529-800efb785ae7',
  '/public-site/images/phu-quoc-05.webp':
    '17b52046-6e75-47d4-83a1-66374eb49076',
  '/public-site/images/phu-quoc-06.webp':
    '973a8a50-9b8e-4082-842d-104b9fa2b8eb',
  '/public-site/images/phu-quoc-07.webp':
    '0a87b251-018e-4181-b30a-55ffd45352c0',
};

async function readImages() {
  cloudinary.config({
    cloud_name: process.env.MEDIA_CLOUDINARY_CLOUD_NAME,
    api_key: process.env.MEDIA_CLOUDINARY_API_KEY,
    api_secret: process.env.MEDIA_CLOUDINARY_API_SECRET,
    secure: true,
  });

  const publicIds = Object.values(mediaIds).map((id) => `media/${id}`);
  const { resources } = await cloudinary.api.resources_by_ids(publicIds);
  const byId = new Map(
    resources.map((resource) => [resource.public_id, resource]),
  );
  const images = new Map();

  for (const [asset, mediaId] of Object.entries(mediaIds)) {
    const publicId = `media/${mediaId}`;
    const resource = byId.get(publicId);

    if (
      !resource?.asset_id ||
      resource.resource_type !== 'image' ||
      resource.type !== 'upload' ||
      resource.format !== 'webp' ||
      !resource.secure_url?.startsWith('https://') ||
      ![resource.width, resource.height, resource.bytes].every(
        (value) => Number.isSafeInteger(value) && value > 0,
      )
    ) {
      throw new Error(`Missing or invalid Cloudinary image for ${asset}`);
    }

    const {
      format,
      bytes,
      width,
      height,
      secure_url: url,
      asset_id: assetId,
    } = resource;
    images.set(asset, {
      mediaId,
      publicId,
      expectedFormat: format,
      ownerUserId: 'seed:public-tours',
      status: 'ready',
      image: { assetId, url, format, bytes, width, height },
    });
  }

  return images;
}

function serializeWithMedia(page, images) {
  return JSON.stringify(page, (_key, value) => {
    if (!value?.asset) {
      return value;
    }

    const media = images.get(value.asset);

    if (!media) {
      throw new Error(`Missing media ID for ${value.asset}`);
    }

    const { url, width, height } = media.image;

    return { mediaId: media.mediaId, url, width, height };
  });
}

async function seedMedia(collection, images) {
  const now = new Date();

  await collection.createIndex({ mediaId: 1 }, { unique: true });
  await collection.bulkWrite(
    Array.from(images.values(), (media) => ({
      updateOne: {
        filter: {
          mediaId: media.mediaId,
          publicId: media.publicId,
          status: 'ready',
          'image.assetId': media.image.assetId,
          'image.url': media.image.url,
        },
        update: { $setOnInsert: { ...media, createdAt: now, updatedAt: now } },
        upsert: true,
      },
    })),
  );
}

async function seedTours(db, images) {
  let changed = 0;

  await db.query('BEGIN');

  try {
    await db.query('LOCK TABLE destinations IN SHARE ROW EXCLUSIVE MODE');

    for (const { slug, locales } of tours) {
      const {
        rows: [current],
      } = await db.query(
        'SELECT id, deleted_at FROM tours WHERE slug = $1 FOR UPDATE',
        [slug],
      );

      if (current?.deleted_at) {
        continue;
      }

      const id = current?.id ?? randomUUID();

      if (!current) {
        await db.query('INSERT INTO tours (id, slug) VALUES ($1, $2)', [
          id,
          slug,
        ]);
      }

      const nameVi = locales.vi.locationLabel.split(',')[0].trim();
      const nameEn = locales.en.locationLabel.split(',')[0].trim();
      const cover = serializeWithMedia(locales.vi.coverImage, images);

      await db.query(
        `INSERT INTO destinations (name_vi, name_en, description, image)
         SELECT $1::text, $2::text, $3, $4::jsonb
         WHERE NOT EXISTS (
           SELECT 1 FROM destinations
           WHERE lower(btrim(name_vi)) = lower($1)
              OR lower(btrim(name_en)) = lower($2)
         )`,
        [nameVi, nameEn, locales.vi.description, cover],
      );

      for (const [locale, page] of Object.entries(locales)) {
        const published = serializeWithMedia(page, images);
        const result = await db.query(
          `INSERT INTO tour_locales (
             tour_id, locale, version, draft_page, published_page, published_at
           ) VALUES ($1, $2, 1, $3, $3, CURRENT_TIMESTAMP)
           ON CONFLICT (tour_id, locale) DO UPDATE
           SET draft_page = EXCLUDED.draft_page,
               published_page = EXCLUDED.published_page,
               published_at = CURRENT_TIMESTAMP,
               version = tour_locales.version + 1
           WHERE tour_locales.draft_page = $4::jsonb
             AND tour_locales.published_page = $4::jsonb`,
          [id, locale, published, JSON.stringify(page)],
        );

        changed += result.rowCount;
      }
    }

    await db.query('SELECT link_legacy_tour_destinations()');
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }

  return changed;
}

async function seed() {
  if (existsSync('.env')) {
    loadEnvFile('.env');
  }

  const env = process.env;

  for (const key of [
    'MONGODB_URL',
    'MEDIA_MONGODB_DB_NAME',
    'TYPEORM_HOST',
    'TYPEORM_USERNAME',
    'BOOKING_POSTGRES_DATABASE',
    'MEDIA_CLOUDINARY_CLOUD_NAME',
    'MEDIA_CLOUDINARY_API_KEY',
    'MEDIA_CLOUDINARY_API_SECRET',
  ]) {
    if (!env[key]?.trim()) {
      throw new Error(`Missing ${key}`);
    }
  }

  const images = await readImages();
  const mongo = new MongoClient(env.MONGODB_URL, {
    serverSelectionTimeoutMS: 10000,
  });
  const db = new Client({
    host: env.TYPEORM_HOST,
    port: Number(env.TYPEORM_PORT || 5432),
    user: env.TYPEORM_USERNAME,
    password: env.TYPEORM_PASSWORD,
    database: env.BOOKING_POSTGRES_DATABASE,
    connectionTimeoutMillis: 5000,
  });

  try {
    await db.connect();
    await db.query('SELECT tour_id FROM tour_locales LIMIT 0');
    await mongo.connect();
    const collection = mongo
      .db(env.MEDIA_MONGODB_DB_NAME)
      .collection('media_assets');

    await seedMedia(collection, images);
    const changed = await seedTours(db, images);

    console.log(
      `${images.size} images ready. ${changed} tour translations written.`,
    );
  } finally {
    await Promise.all([db.end(), mongo.close()]);
  }
}

seed().catch((error) => {
  const message = /^(Missing |Missing or invalid )/.test(error.message)
    ? error.message
    : `Check Booking migrations, Media and Cloudinary (${error.code ?? error.http_code ?? 'unknown error'}).`;

  console.error('Tour seed failed.', message);
  process.exitCode = 1;
});
