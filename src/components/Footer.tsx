import { Link } from "react-router-dom";
import { useStore } from "../store";
import { Logo } from "./Logo";
import { INSTAGRAM, PHONE, PHONE_DISPLAY } from "../data";

export function Footer() {
  const { t } = useStore();

  return (
    <footer className="footer">
      <div className="footer-inner">
        <div className="footer-grid">
          <div className="footer-brand">
            <Logo className="footer-logo" />
            <p className="footer-tagline">{t("announcement.short")}</p>
          </div>

          <div className="footer-col">
            <h3>{t("footer.shop")}</h3>
            <ul>
              <li>
                <Link to="/drops">{t("footer.drops")}</Link>
              </li>
              <li>
                <Link to="/shop">{t("nav.shopAll")}</Link>
              </li>
              <li>
                <Link to="/checkout">{t("nav.bag")}</Link>
              </li>
              <li>
                <Link to="/tracking" className="footer-track-link">
                  {t("footer.track")}
                </Link>
              </li>
            </ul>
          </div>

          <div className="footer-col">
            <h3>{t("footer.help")}</h3>
            <ul>
              <li>{t("footer.shipping")}</li>
              <li>{t("footer.delivery")}</li>
              <li>{t("footer.meetup")}</li>
              <li>{t("footer.hours")}</li>
            </ul>
          </div>

          <div className="footer-col">
            <h3>{t("footer.contact")}</h3>
            <ul>
              <li>
                <a href={`sms:${PHONE}`}>{PHONE_DISPLAY}</a>
              </li>
              <li>
                <a href="https://instagram.com/fll.apparel" target="_blank" rel="noreferrer">
                  {INSTAGRAM}
                </a>
              </li>
              <li>{t("footer.built")}</li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <span>
            © {new Date().getFullYear()} FLL APPAREL. {t("footer.rights")}
          </span>
          <span>EN / ES · USD $</span>
        </div>
      </div>
    </footer>
  );
}
