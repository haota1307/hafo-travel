import Image from "next/image";
import { useTranslations } from "next-intl";
import { publicSiteConfig } from "@/features/public-site/site.config";

export function SiteBrandImages() {
  const t = useTranslations("siteSettings.images");
  const { logo, inverseLogo, favicon } = publicSiteConfig.brand;

  return (
    <dl className="grid max-w-sm grid-cols-[minmax(0,1fr)_5.5rem] gap-3">
      <div className="space-y-2">
        <dt className="font-medium">{t("logo")}</dt>
        <dd className="flex h-[4.5rem] items-center rounded-lg border bg-muted/30 px-4">
          <Image
            src={logo}
            alt={publicSiteConfig.name}
            width={300}
            height={64}
            className="h-auto w-full max-w-40 dark:hidden"
          />
          <Image
            src={inverseLogo}
            alt={publicSiteConfig.name}
            width={300}
            height={64}
            className="hidden h-auto w-full max-w-40 dark:block"
          />
        </dd>
      </div>
      <div className="space-y-2">
        <dt className="font-medium">{t("favicon")}</dt>
        <dd className="grid h-[4.5rem] place-items-center rounded-lg border bg-muted/30">
          <Image src={favicon} alt="" width={28} height={28} />
        </dd>
      </div>
    </dl>
  );
}

export function SiteSharingImage() {
  const t = useTranslations("siteSettings.images");

  return (
    <figure className="max-w-xs space-y-2">
      <figcaption className="font-medium">{t("sharing")}</figcaption>
      <div className="relative aspect-[1200/630] overflow-hidden rounded-lg border bg-muted">
        <Image
          src={publicSiteConfig.brand.openGraph}
          alt={publicSiteConfig.name}
          fill
          sizes="(max-width: 352px) 100vw, 320px"
          className="object-contain"
        />
      </div>
    </figure>
  );
}
