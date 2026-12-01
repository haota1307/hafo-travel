import { publicImages } from "../data/image-assets";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { SiteMark } from "./site-mark";
import { Link } from "@/i18n/navigation";
import { PublicImage } from "@/features/public-site/components/public-image";
import type { SiteSettings } from "@/features/site-settings/site-settings.schema";

export function SiteFooter({
  settings: { values, logo },
}: {
  settings: SiteSettings;
}) {
  const t = useTranslations("publicSite");
  const locale = useLocale();
  const { name, phone, email, address, mapUrl, zaloUrl, facebookUrl } = values;
  const tagline = locale === "en" ? values.taglineEn : values.taglineVi;
  const contacts = [
    { key: "phone", label: phone, href: `tel:${phone.replace(/\s/g, "")}` },
    { key: "email", label: email, href: `mailto:${email}` },
    {
      key: "address",
      label: address || (mapUrl && t("footer.map")),
      href: mapUrl,
    },
    { key: "zalo", label: zaloUrl && t("footer.zalo"), href: zaloUrl },
    {
      key: "facebook",
      label: facebookUrl && t("footer.facebook"),
      href: facebookUrl,
    },
  ];

  return (
    <>
      <div className="footer site-inverse" role="contentinfo">
        <div className="container">
          <div className="footer__in">
            <div className="footer__visual">
              <PublicImage
                loading="lazy"
                src={publicImages.footer}
                alt=""
                className="footer__illustration"
              />
              <div className="footer__layer"></div>
            </div>
            <div className="footer-top">
              <div className="row mobile-column mobile-gap-56">
                <div className="column column-4">
                  <Link href="/" className="footer-logo" aria-label={name}>
                    {logo ? (
                      <Image
                        src={logo.url}
                        alt=""
                        width={logo.width}
                        height={logo.height}
                        unoptimized
                        className="footer-logo__image"
                      />
                    ) : (
                      <div>
                        <SiteMark className="footer-logo__icon" />
                      </div>
                    )}
                    <div className="footer-logo__title">{name}</div>
                  </Link>
                </div>
                <div className="column column-8">
                  <div className="row mobile-column mobile-gap-56">
                    <div className="column column-6">
                      <div className="footer-top__links">
                        <div className="footer-top__link">
                          <Link href="/experiences" className="h3 color-white">
                            {t.rich("footer.experiences", {
                              emphasis: (chunks) => (
                                <span className="color-white-40">{chunks}</span>
                              ),
                            })}
                          </Link>
                        </div>
                        <div className="footer-top__link">
                          <Link href="/contacts" className="h3 color-white">
                            {t.rich("footer.contacts", {
                              emphasis: (chunks) => (
                                <span className="color-white-40">{chunks}</span>
                              ),
                            })}
                          </Link>
                        </div>
                      </div>
                    </div>
                    <div className="column column-6">
                      <div className="footer-top__contacts">
                        {contacts.map(
                          ({ key, label, href }) =>
                            label && (
                              <div key={key} className="footer-top__contact">
                                {href ? (
                                  <a
                                    href={href}
                                    className="body-lg color-white"
                                  >
                                    {label}
                                  </a>
                                ) : (
                                  <p className="body-lg color-white">{label}</p>
                                )}
                              </div>
                            ),
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <div className="footer-bottom__in">
            <div className="footer__l">
              <div className="footer__copy">
                <div className="button-sm color-white-60">
                  {t("footer.copyright", {
                    name,
                    year: 2026,
                  })}
                </div>
                <div className="footer__copy-dec"></div>
              </div>
              {tagline && (
                <p className="footer-made-by mobile-hidden body-sm color-white-60">
                  {tagline}
                </p>
              )}
            </div>
            <div className="footer-bottom__links">
              <div className="footer-bottom__link">
                <Link
                  href="/terms-and-conditions"
                  className="button-sm color-white-60"
                >
                  {t("terms.title")}
                </Link>
              </div>
              <div className="footer-bottom__link">
                <Link
                  href="/privacy-policy"
                  className="button-sm color-white-60"
                >
                  {t("privacy.title")}
                </Link>
              </div>
            </div>
            {tagline && (
              <p className="footer-made-by mobile-visible body-sm color-white-60">
                {tagline}
              </p>
            )}
          </div>
          <div className="footer-bottom__dec"></div>
        </div>
      </div>
    </>
  );
}
