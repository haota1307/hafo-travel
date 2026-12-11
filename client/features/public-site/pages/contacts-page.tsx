import { PublicContentText } from "@/features/public-site/components/public-content-text";
import { publicImages } from "../data/image-assets";
import { SiteMark } from "@/features/public-site/components/site-mark";
import { useTranslations } from "next-intl";
import { PublicImage } from "@/features/public-site/components/public-image";
import {
  ContactForm,
  type ContactFormProps,
} from "@/features/public-site/components/contact-form";

export function ContactsPage({
  retreat,
  selectedDeparture,
  content,
}: ContactFormProps & {
  content?: { title: string; text: string; image: string; label: string };
}) {
  const t = useTranslations("publicSite");

  return (
    <>
      <div className="page-padding">
        <div className="contact-us">
          <div className="contact-us__in">
            <div className="contact-us__column">
              <div className="contact-us__visual">
                <PublicImage
                  src={content?.image || publicImages.contact}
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
                      <div className="body-md">
                        {content?.label || t("contacts")}
                      </div>
                    </div>
                    <h1
                      data-anim="contacts-title"
                      className="h2 mobile-font-size-36"
                    >
                      <PublicContentText field="title">
                        {content?.title || t("getInTouch")}
                      </PublicContentText>
                    </h1>
                    <div className="mobile-margin-top-minus-8">
                      <div
                        data-anim="contacts-description"
                        className="body-lg color-white-60"
                      >
                        <PublicContentText field="text">
                          {content?.text || t("contactsPage.description")}
                        </PublicContentText>
                      </div>
                    </div>
                  </div>
                </div>
                <ContactForm
                  key={JSON.stringify([retreat?.slug, selectedDeparture])}
                  retreat={retreat}
                  selectedDeparture={selectedDeparture}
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
