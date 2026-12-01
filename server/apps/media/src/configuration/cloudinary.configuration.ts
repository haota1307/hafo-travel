import { IsString } from 'class-validator';

export class CloudinaryConfiguration {
  @IsString()
  CLOUD_NAME = process.env['MEDIA_CLOUDINARY_CLOUD_NAME'] || '';

  @IsString()
  API_KEY = process.env['MEDIA_CLOUDINARY_API_KEY'] || '';

  @IsString()
  API_SECRET = process.env['MEDIA_CLOUDINARY_API_SECRET'] || '';
}
