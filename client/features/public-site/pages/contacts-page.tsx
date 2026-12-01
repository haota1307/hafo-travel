import { publicImages } from "../data/image-assets";
import { SiteMark } from "@/features/public-site/components/site-mark";
import { useTranslations } from "next-intl";
import { PublicImage } from "@/features/public-site/components/public-image";
import { ContactForm } from "@/features/public-site/components/contact-form";
import { getRetreats } from "../data/retreats";

export function ContactsPage({ retreatSlug }: { retreatSlug?: string }) {
  const t = useTranslations("publicSite");
  const retreat = retreatSlug
    ? getRetreats(t).find((item) => item.slug === retreatSlug)
    : undefined;

  return (
    <>
      <div className="page-padding">
        <div className="contact-us">
          <div className="contact-us__in">
            <div className="contact-us__column">
              <div className="contact-us__visual">
                <PublicImage
                  src={publicImages.contact}
                  loading="eager"
                  alt=""
                  className="contact-us__illustration"
                />
              </div>
              <div className="contact-us__dec contact-us__dec--1"></div>
            </div>
            <div className="contact-us__column">
              <div className="contact-us__content">
                <div className="contact-us__head">
                  <div className="head head--column-gap-24">
                    <div data-anim="contacts-head" className="head__title">
                      <SiteMark className="logo-mini" />
                      <div className="body-md">{t("contacts")}</div>
                    </div>
                    <h1
                      data-anim="contacts-title"
                      className="h2 mobile-font-size-36"
                    >
                      {t("getInTouch")}
                    </h1>
                    <div className="mobile-margin-top-minus-8">
                      <div
                        data-anim="contacts-description"
                        className="body-lg color-white-60"
                      >
                        {t("contactsPage.description")}
                      </div>
                    </div>
                  </div>
                </div>
                <ContactForm
                  key={retreat?.slug ?? "general"}
                  retreatSlug={retreat?.slug}
                  retreatName={retreat?.title.join(" ")}
                />
              </div>
            </div>
            <div className="contact-us__dec contact-us__dec--2"></div>
          </div>
        </div>
      </div>
    </>
  );
}
